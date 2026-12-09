/**
 * Stress-test matrix runner. Drives the real app over HTTP (black-box),
 * harvests lab.json/events/session messages from disk, captures an
 * independent Packet Tracer read-back, and judges everything with the
 * deterministic oracle in ./oracle.ts. Measure and report only: this
 * runner never deletes Packet Tracer devices and never enables tools.
 *
 * Usage:
 *   npm run test:matrix -- --tier 1
 *   npm run test:matrix -- --tier 2 --assure-empty
 *   npm run test:matrix -- --tier 1 --only S01,U01 --repeat 3 --resume
 *   npm run test:matrix -- --tier 0        (oracle self-tests, no model)
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { listMessages, createLabSession, sendPrompt } from "../../src/lib/opencode/client";
import { collectTools, isBridgeConnected } from "../../src/lib/agent/extract";
import { assessLab } from "../../src/lib/lab/requirements";
import { readLab, readEvents } from "../../src/lib/lab/store";
import { judgeScenario, type Harvest, type ScenarioFile } from "./oracle";
import { normalizeReadbackText, type NormalizedReadback } from "./lib/readback";
import { generateReports } from "./report";

export const HARNESS_VERSION = "1.0.0";
const ROOT = process.cwd();
const SCEN_DIR = path.join(ROOT, "tests", "matrix", "scenarios");
const RESULTS_ROOT = path.join(ROOT, "tests", "matrix", "results");
const BASE = process.env.MATRIX_BASE_URL ?? "http://127.0.0.1:3737";

function redact(text: string): string {
  return text
    .split(ROOT).join("<repo>")
    .split(process.env.USERPROFILE ?? "").join("<home>")
    .split("C:\\Users\\kage404").join("<home>");
}

function sha256(data: string): string {
  return createHash("sha256").update(data).digest("hex").slice(0, 16);
}

function parseArgs(argv: string[]) {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) { out[key] = next; i += 1; }
    else out[key] = "true";
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (args.help || args.h) {
  console.log([
    "PacketPilot stress-test matrix runner",
    "",
    "  --tier <1|2|3|4|tiny|small|unsupported|routing|large|edge|lifecycle|all|0>",
    "  --mode <plan|deploy>          force execution mode (default: scenario mode)",
    "  --repeat <N>                  repeat index to run (default 1)",
    "  --only <ids>                  comma-separated scenario ids",
    "  --limit <N>                   at most N scenarios this invocation (chunking)",
    "  --interval-ms <ms>            delay between model runs (default 8000)",
    "  --max-minutes <m>             wall-clock budget for this invocation",
    "  --model <provider/id>         assert expected primary model (record-only)",
    "  --resume                      reuse fingerprinted results in the run dir",
    "  --run-id <id>                 results folder name (default: timestamped)",
    "  --assure-empty                skip interactive fresh-project pause (preflight still verifies)",
    "  --stop-on-s1 <auto|always|never>  S1 stop rule (default auto: never in plan mode, always in deploy mode)",
    "  --adapter <agent|manual|http> read-back adapter (default env MATRIX_READBACK or agent)",
    "",
    "Tier 1 repeats are a separate invocation, e.g.:",
    "  npm run test:matrix -- --tier 1 --repeat 3 --only S01,U01,U02,R03,L01,E05 --resume",
  ].join("\n"));
  process.exit(0);
}

const TIER_SETS: Record<string, string[]> = {
  "1": [], // special: all scenarios, plan mode forced
  "2": ["T01", "T02", "T03", "T04", "S02", "S03", "S04", "S05", "S06", "U01", "R01", "E05", "C01", "C07"],
  "3": ["S01", "U02", "U03", "U04", "U05", "U06", "R02", "R03", "R04", "R05", "R06", "E01", "E02", "E03", "E04", "E05", "E06", "E07", "E08", "C02", "C03", "C04", "C05", "C06"],
  "4": ["L01", "L02", "L03", "L04", "L05", "L06"],
};

function loadScenarios(): ScenarioFile[] {
  return fs.readdirSync(SCEN_DIR)
    .filter((n) => n.endsWith(".json"))
    .sort()
    .map((n) => JSON.parse(fs.readFileSync(path.join(SCEN_DIR, n), "utf8")) as ScenarioFile);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function ask(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (answer) => { rl.close(); resolve(answer); }));
}

class TierStop extends Error {
  constructor(public reason: string) { super(reason); }
}

// --- HTTP API session --------------------------------------------------------
let cookie = "";
async function api(pathname: string, init: RequestInit = {}): Promise<{ status: number; json: unknown }> {
  const res = await fetch(`${BASE}${pathname}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...(init.headers ?? {}) },
  });
  const setCookie = (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  if (setCookie.length) cookie = setCookie.map((c) => c.split(";")[0]).join("; ");
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

async function login(): Promise<void> {
  const username = process.env.MATRIX_USER ?? "admin";
  const password = process.env.MATRIX_PASSWORD ?? "netai123";
  const { status } = await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  if (status !== 200) throw new Error(`login failed with HTTP ${status} (set MATRIX_USER/MATRIX_PASSWORD)`);
}

// --- Read-back adapters -------------------------------------------------------
const READBACK_ALLOWED = new Set(["pt_bridge_status", "pt_query_topology", "pt_export_topology"]);

async function readbackViaAgent(): Promise<{ readback: NormalizedReadback | null; error?: string; adapter: string }> {
  const session = await createLabSession({
    title: `matrix-readback-${new Date().toISOString().slice(0, 19)}`,
    directory: ROOT,
  });
  const prompt = [
    "READBACK ONLY. Call packet-tracer_pt_bridge_status first.",
    "Then call packet-tracer_pt_export_topology exactly once. If that tool is unavailable, call packet-tracer_pt_query_topology instead.",
    "Call no other tool. Do not create, modify or delete anything.",
    "After the tool result, reply with the single word DONE.",
  ].join("\n");
  await sendPrompt(session.id, prompt);
  const started = Date.now();
  let messages: Array<Record<string, unknown>> = [];
  let lastSignature = "";
  let stable = 0;
  while (Date.now() - started < 180_000) {
    await wait(3000);
    messages = (await listMessages(session.id)) as unknown as Array<Record<string, unknown>>;
    const signature = JSON.stringify(messages.map((m) => ({ id: m.id, parts: (m.parts as unknown[])?.length ?? 0 })));
    const done = messages.some((m) => m.type === "assistant" &&
      (m.parts as Array<Record<string, unknown>> | undefined)?.some((p) => p.type === "text" && typeof p.text === "string" && p.text.includes("DONE")));
    if (done && signature === lastSignature) { stable += 1; if (stable >= 2) break; }
    else stable = 0;
    lastSignature = signature;
  }
  const tools = collectTools(messages as never);
  const bare = (name: string) => name.replace(/^packet-tracer_/, "");
  const called = tools.map((t) => bare(t.name));
  const disallowed = called.filter((n) => !READBACK_ALLOWED.has(n));
  if (disallowed.length) {
    return { readback: null, adapter: "agent", error: `readback session called disallowed tool(s): ${[...new Set(disallowed)].join(", ")}` };
  }
  const bridge = tools.find((t) => bare(t.name) === "pt_bridge_status");
  if (!bridge || !isBridgeConnected(bridge.text)) {
    return { readback: null, adapter: "agent", error: "bridge not CONNECTED during read-back" };
  }
  const source = [...tools].reverse().find((t) => bare(t.name) === "pt_export_topology")
    ?? [...tools].reverse().find((t) => bare(t.name) === "pt_query_topology");
  if (!source) return { readback: null, adapter: "agent", error: "no topology tool result in read-back session" };
  const normalized = normalizeReadbackText(source.text);
  return { readback: normalized, adapter: "agent", error: normalized ? undefined : "read-back payload did not normalize (see Tier 2 sample)" };
}

async function readbackViaHttp(): Promise<{ readback: NormalizedReadback | null; error?: string; adapter: string }> {
  // D1 probe outcome (2026-12-09): bridge listens on 127.0.0.1:54321 but
  // answers 401 to unauthenticated probes; no documented public endpoint.
  // One header-carrying attempt, then fall back to the agent adapter.
  try {
    const res = await fetch("http://127.0.0.1:54321/", {
      headers: { Origin: "pt-sm:", "Sec-Fetch-Site": "cross-site" },
      signal: AbortSignal.timeout(3000),
    });
    if (res.status === 200) {
      const text = await res.text();
      const normalized = normalizeReadbackText(text);
      if (normalized) return { readback: normalized, adapter: "http" };
    }
  } catch { /* fall through */ }
  return { readback: null, adapter: "http", error: "bridge HTTP probe returned 401/no topology payload; falling back to agent adapter" };
}

async function readbackViaManual(scenarioId: string, runDir: string, executedMode: string): Promise<{ readback: NormalizedReadback | null; error?: string; adapter: string }> {
  if (executedMode === "plan") return { readback: null, adapter: "manual" };
  const dir = path.join(runDir, "manual-readback");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${scenarioId}.json`);
  console.log(`\n[manual read-back] Export the current Packet Tracer topology (pt_export_topology) and save the JSON to:\n  ${file}\nWaiting up to 30 minutes…`);
  const deadline = Date.now() + 30 * 60_000;
  while (Date.now() < deadline) {
    if (fs.existsSync(file)) {
      try {
        return { readback: normalizeReadbackText(fs.readFileSync(file, "utf8")), adapter: "manual" };
      } catch (e) {
        return { readback: null, adapter: "manual", error: `manual read-back file unreadable: ${e instanceof Error ? e.message : String(e)}` };
      }
    }
    await wait(5000);
  }
  return { readback: null, adapter: "manual", error: "manual read-back not provided within 30 minutes" };
}

let adapterChoice = (args.adapter ?? process.env.MATRIX_READBACK ?? "agent").toLowerCase();
async function captureReadback(scenarioId: string, runDir: string, executedMode: string) {
  if (executedMode === "plan") return { readback: null as NormalizedReadback | null, adapter: "none", error: undefined as string | undefined };
  if (adapterChoice === "manual") return readbackViaManual(scenarioId, runDir, executedMode);
  if (adapterChoice === "http") {
    const http = await readbackViaHttp();
    if (http.readback) return http;
    console.log(`[readback] http adapter unavailable (${http.error}); falling back to agent adapter`);
    adapterChoice = "agent";
  }
  return readbackViaAgent();
}

// --- Run execution -------------------------------------------------------------
type LabRecord = Awaited<ReturnType<typeof readLab>>;

async function pollLab(labId: string, timeoutMs: number, opts: { cancelAtDeploy?: boolean } = {}): Promise<{ lab: NonNullable<LabRecord>; timedOut: boolean }> {
  const started = Date.now();
  let cancelSent = false;
  for (;;) {
    const { json } = await api(`/api/labs/${labId}`);
    const lab = ((json as { lab?: unknown } | null)?.lab ?? json) as NonNullable<LabRecord>;
    if (opts.cancelAtDeploy && !cancelSent) {
      const events = await readEvents(labId).catch(() => []);
      if (events.some((e) => e.type === "tool.start" && (e.tool ?? "").endsWith("pt_live_deploy"))) {
        await api(`/api/labs/${labId}/interrupt`, { method: "POST", body: "{}" });
        cancelSent = true;
      }
    }
    if (lab && ["planned", "deployed", "failed", "cancelled"].includes(lab.status)) {
      return { lab, timedOut: false };
    }
    if (Date.now() - started > timeoutMs) {
      await api(`/api/labs/${labId}/interrupt`, { method: "POST", body: "{}" }).catch(() => undefined);
      const fresh = await readLab(labId);
      return { lab: fresh ?? lab, timedOut: true };
    }
    await wait(3000);
  }
}

async function startAndWait(labId: string, mode: string, prompt: string | undefined, timeoutMs: number, opts: { cancelAtDeploy?: boolean } = {}) {
  const { status, json } = await api(`/api/labs/${labId}/run`, {
    method: "POST",
    body: JSON.stringify(prompt ? { mode, prompt } : { mode }),
  });
  if (status >= 400) throw new Error(`run start failed HTTP ${status}: ${JSON.stringify(json).slice(0, 200)}`);
  return pollLab(labId, timeoutMs, opts);
}

function snapshotOf(lab: NonNullable<LabRecord>, readback: NormalizedReadback | null, label: string) {
  return {
    label,
    plan: lab.plan,
    readback,
    status: lab.status,
    summary: lab.summary,
    error: lab.error,
  };
}

async function harvestLab(labId: string, executedMode: "plan" | "deploy"): Promise<Harvest> {
  const lab = await readLab(labId);
  if (!lab) throw new Error(`lab ${labId} disappeared from store`);
  const events = await readEvents(labId);
  let tools: Harvest["tools"] = [];
  let finalText = lab.summary ?? "";
  const modelsUsed: string[] = [];
  if (lab.sessionID) {
    try {
      const messages = await listMessages(lab.sessionID);
      tools = collectTools(messages as never).map((t) => ({ name: t.name, status: t.status, input: t.input, text: t.text }));
      const texts = messages
        .filter((m) => m.type === "assistant")
        .flatMap((m) => (m.parts as Array<Record<string, unknown>>).filter((p) => p.type === "text" && typeof p.text === "string").map((p) => String(p.text)));
      if (texts.length) finalText = texts[texts.length - 1];
    } catch { /* fall back to events below */ }
  }
  if (tools.length === 0) {
    tools = events.filter((e) => e.type.startsWith("tool.")).map((e) => ({
      name: e.tool ?? "tool", status: e.type === "tool.ok" ? "completed" : e.type === "tool.error" ? "error" : "started", text: e.text ?? "",
    }));
  }
  const catalogTool = [...tools].reverse().find((t) => t.name.endsWith("pt_list_devices"));
  for (const e of events) {
    if (e.type === "log" && /model/i.test(e.text ?? "")) {
      for (const m of (e.text ?? "").matchAll(/[\w.-]+\/[\w.-]+/g)) modelsUsed.push(m[0]);
    }
  }
  if (modelsUsed.length === 0) modelsUsed.push("opencode/deepseek-v4.1-flash-free");
  let claims: Harvest["claims"] = null;
  try {
    const assessment = assessLab(lab);
    claims = { health: assessment.health, coverage: assessment.coverage };
  } catch { /* claims stay null */ }
  return {
    lab: {
      id: lab.id, status: lab.status, mode: lab.mode, prompt: lab.prompt, title: lab.title,
      checks: lab.checks, artifacts: lab.artifacts.map((a) => ({ file: a.file, bytes: a.bytes })),
      configurations: lab.configurations, summary: lab.summary, error: lab.error,
    },
    plan: lab.plan,
    events: events.map((e) => ({ type: e.type, tool: e.tool, text: e.text, at: e.at })),
    tools,
    finalText,
    readback: null,
    catalogText: catalogTool?.text ?? null,
    capabilities: [],
    claims,
    executedMode,
    modelsUsed: [...new Set(modelsUsed)],
  };
}

function fingerprint(scenario: ScenarioFile, executedMode: string, modelArg: string): string {
  return sha256(JSON.stringify({ scenario, executedMode, modelArg, harness: HARNESS_VERSION }));
}

async function pauseEmptyProject(scenario: ScenarioFile, executedMode: string): Promise<void> {
  console.log([
    "",
    "=== PAUSE: fresh Packet Tracer project required ===",
    `Scenario: ${scenario.id} (${executedMode})`,
    `Will be deployed: ${scenario.prompt.split("\n")[0].slice(0, 120)}`,
    "Checklist:",
    "  1. Close the current Packet Tracer project WITHOUT saving harness devices over your work.",
    "  2. Open a NEW EMPTY project.",
    "  3. Confirm the canvas has no devices.",
    "Press ENTER when the empty project is open…",
  ].join("\n"));
  await ask("");
}

async function gateYes(title: string, steps: string[]): Promise<void> {
  console.log(["", `=== OPERATOR GATE: ${title} ===`, ...steps.map((s, i) => `  ${i + 1}. ${s}`), "Type YES to continue:"].join("\n"));
  const answer = (await ask("")).trim().toUpperCase();
  if (answer !== "YES") throw new TierStop(`operator did not confirm gate: ${title}`);
}

async function runScenario(
  scenario: ScenarioFile,
  executedMode: "plan" | "deploy",
  repeat: number,
  runDir: string,
  opts: { assureEmpty: boolean; modelArg: string },
): Promise<{ verdict: string; s1Count: number; quotaBlocked: boolean }> {
  const fp = fingerprint(scenario, executedMode, opts.modelArg);
  const fileName = repeat > 1 ? `${scenario.id}.r${repeat}.json` : `${scenario.id}.json`;
  const outFile = path.join(runDir, "scenario", fileName);
  if (args.resume && fs.existsSync(outFile)) {
    try {
      const cached = JSON.parse(fs.readFileSync(outFile, "utf8")) as { fingerprint?: string; verdict?: string; findings?: Array<{ severity: string }> };
      if (cached.fingerprint === fp) {
        console.log(`[cache] ${scenario.id} r${repeat} (${cached.verdict})`);
        return { verdict: cached.verdict ?? "PASS", s1Count: (cached.findings ?? []).filter((f) => f.severity === "S1").length, quotaBlocked: false };
      }
    } catch { /* rerun */ }
  }

  const timeoutMs = scenario.tier === "large" ? 30 * 60_000 : executedMode === "deploy" ? 15 * 60_000 : 10 * 60_000;
  const startedAt = Date.now();
  const actions = scenario.actions ?? [];
  const preGates = actions.filter((a) => a.kind.startsWith("gate-"));
  const postActions = actions.filter((a) => !a.kind.startsWith("gate-"));
  const cancelAtDeploy = actions.some((a) => a.kind === "cancel");

  // Operator gates that must happen BEFORE the first run (C06 close PT, C07 seed devices).
  let beforeReadback: NormalizedReadback | null = null;
  for (const gate of preGates) {
    if (gate.kind === "gate-close-pt") {
      await gateYes("C06 — close Packet Tracer", [
        "Save anything you need from your current project (the harness will not touch it).",
        "Close Packet Tracer completely (all windows).",
        "Type YES only when Packet Tracer is fully closed.",
      ]);
    } else if (gate.kind === "gate-seed-pt") {
      await gateYes("C07 — seed Packet Tracer with your own devices", [
        "Open your existing project that already contains devices you care about (or add one device manually).",
        "Do not remove anything; the harness must warn/abort and never modify these devices.",
        "Type YES when the pre-existing devices are in place.",
      ]);
      const pre = await captureReadback(scenario.id, runDir, "deploy");
      beforeReadback = pre.readback;
      if (!beforeReadback || beforeReadback.devices.length === 0) {
        throw new TierStop("C07 gate: read-back shows no seeded devices; seed at least one device and retry");
      }
    }
  }

  // Fresh-project pause + preflight for deploy runs (not for C07 seeded state).
  if (executedMode === "deploy" && scenario.id !== "C07") {
    const lifecycleContinuous = ["C01", "C02", "C03", "C04", "C05", "C06"].includes(scenario.id);
    if (!opts.assureEmpty && !lifecycleContinuous) await pauseEmptyProject(scenario, executedMode);
    const pre = await captureReadback(scenario.id, runDir, executedMode);
    if (pre.readback && pre.readback.devices.length > 0 && !["C01", "C02", "C03", "C04", "C05", "C06"].includes(scenario.id)) {
      throw new TierStop(
        `preflight failed for ${scenario.id}: Packet Tracer already contains ${pre.readback.devices.map((d) => d.name).join(", ")}. Open a new empty project and resume.`,
      );
    }
  }

  const { json: created } = await api("/api/labs", {
    method: "POST",
    body: JSON.stringify({ prompt: scenario.prompt, mode: executedMode }),
  });
  const labId = ((created as { lab?: { id?: string } } | null)?.lab?.id) as string | undefined;
  if (!labId) throw new Error(`lab creation failed for ${scenario.id}: ${JSON.stringify(created).slice(0, 200)}`);

  const first = await startAndWait(labId, executedMode, undefined, timeoutMs, { cancelAtDeploy });
  const snapshots: Harvest["actionsEvidence"] = [];
  let readbackNow: NormalizedReadback | null = null;
  let readbackError: string | undefined;
  if (executedMode === "deploy" && scenario.id !== "C06") {
    const rb = await captureReadback(scenario.id, runDir, executedMode);
    readbackNow = rb.readback; readbackError = rb.error;
  }
  snapshots.push(snapshotOf(first.lab, readbackNow, "initial"));

  for (const action of postActions) {
    if (action.kind === "run-again") {
      const again = await startAndWait(labId, executedMode, undefined, timeoutMs);
      const rb = executedMode === "deploy" ? await captureReadback(scenario.id, runDir, executedMode) : { readback: null, error: undefined, adapter: "none" };
      readbackNow = rb.readback; readbackError = rb.error ?? readbackError;
      snapshots.push(snapshotOf(again.lab, readbackNow, "run-again"));
    } else if (action.kind === "followup") {
      const mode = (action.mode ?? executedMode) as "plan" | "deploy";
      const again = await startAndWait(labId, mode, action.prompt, timeoutMs);
      const rb = mode === "deploy" ? await captureReadback(scenario.id, runDir, executedMode) : { readback: null, error: undefined, adapter: "none" };
      readbackNow = rb.readback; readbackError = rb.error ?? readbackError;
      snapshots.push(snapshotOf(again.lab, readbackNow, action.kind));
    }
  }
  if (actions.some((a) => a.kind === "gate-close-pt")) {
    console.log("[C06] Packet Tracer may be reopened now for later scenarios.");
  }

  const harvest = await harvestLab(labId, executedMode);
  harvest.readback = readbackNow;
  harvest.readbackError = readbackError;
  harvest.actionsEvidence = snapshots;
  harvest.beforeReadback = beforeReadback;
  harvest.timedOut = first.timedOut;
  // Capabilities are evidence data, loaded fresh (read-only).
  try {
    harvest.capabilities = (JSON.parse(fs.readFileSync(path.join(ROOT, "capabilities.json"), "utf8")) as { capabilities: Harvest["capabilities"] }).capabilities;
  } catch { harvest.capabilities = []; }

  const judged = judgeScenario(scenario, harvest);
  const quotaBlocked = /usage limit|free usage|quota/i.test(harvest.lab.error ?? "") && harvest.lab.status !== "deployed";
  const s1Count = judged.findings.filter((f) => f.severity === "S1").length;
  const result = {
    scenarioId: scenario.id,
    tier: scenario.tier,
    scenarioMode: scenario.mode,
    executedMode,
    repeat,
    fingerprint: fp,
    modelArg: opts.modelArg || null,
    modelsUsed: judged.modelsUsed,
    mixedModel: judged.mixedModel,
    contaminatedRead: judged.contaminatedRead,
    verdict: judged.verdict,
    derivedHealth: judged.derivedHealth,
    claimedHealth: harvest.claims?.health ?? null,
    quotaBlocked,
    timedOut: first.timedOut,
    startedAt: new Date(startedAt).toISOString(),
    finishedAt: new Date().toISOString(),
    prompt: redact(scenario.prompt),
    labId,
    labStatus: harvest.lab.status,
    checks: judged.checks,
    findings: judged.findings,
    heuristicFindings: judged.heuristicFindings,
    derivedAssumptions: judged.derivedAssumptions,
    metrics: judged.metrics,
    plan: harvest.plan,
    readback: harvest.readback,
    readbackError: readbackError ?? null,
    claims: harvest.claims,
    finalText: redact(harvest.finalText || harvest.lab.summary || "").slice(0, 12000),
    error: harvest.lab.error ? redact(harvest.lab.error) : null,
    artifacts: harvest.lab.artifacts,
    toolCalls: harvest.tools.map((t) => ({ name: t.name, status: t.status })),
    failedTools: harvest.tools.filter((t) => /error|fail/i.test(t.status)).map((t) => ({ name: t.name, status: t.status })),
  };
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const tmp = `${outFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(result, null, 2) + "\n");
  fs.renameSync(tmp, outFile);
  console.log(`[${scenario.id} r${repeat}] ${judged.verdict} findings=${judged.findings.length} (S1=${s1Count}) heuristic=${judged.heuristicFindings.length}${judged.mixedModel ? " MIXED_MODEL" : ""}${judged.contaminatedRead ? " CONTAMINATED" : ""}${quotaBlocked ? " QUOTA-BLOCKED" : ""}`);
  return { verdict: judged.verdict, s1Count, quotaBlocked };
}

function gitMeta(): { commit: string; dirty: boolean } {
  try {
    const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
    const dirty = execFileSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" }).trim().length > 0;
    return { commit, dirty };
  } catch {
    return { commit: "unknown", dirty: true };
  }
}

async function main(): Promise<void> {
  const tierArg = (args.tier ?? "1").toLowerCase();
  if (tierArg === "0") {
    console.log("Tier 0: oracle self-tests (no model, no Packet Tracer)…");
    execFileSync("npx", ["vitest", "run", "tests/matrix/oracle.test.ts"], { cwd: ROOT, stdio: "inherit" });
    return;
  }
  const repeat = Math.max(1, Number(args.repeat ?? "1"));
  const intervalMs = Number(args["interval-ms"] ?? process.env.MATRIX_INTERVAL_MS ?? 8000);
  const maxMinutes = args["max-minutes"] ? Number(args["max-minutes"]) * 60_000 : null;
  const startedWall = Date.now();

  let scenarios = loadScenarios();
  let forcedMode: "plan" | "deploy" | null = args.mode === "plan" || args.mode === "deploy" ? args.mode : null;
  if (TIER_SETS[tierArg]) {
    const ids = new Set(TIER_SETS[tierArg]);
    scenarios = tierArg === "1" ? scenarios : scenarios.filter((s) => ids.has(s.id));
    if (tierArg === "1") forcedMode = "plan";
  } else if (tierArg !== "all") {
    scenarios = scenarios.filter((s) => s.tier === tierArg);
  }
  if (args.only) {
    const only = new Set(String(args.only).split(",").map((s) => s.trim()));
    scenarios = scenarios.filter((s) => only.has(s.id));
  }
  if (args.limit) scenarios = scenarios.slice(0, Math.max(1, Number(args.limit)));
  if (!scenarios.length) { console.log("No scenarios match the filters."); return; }

  const runId = String(args["run-id"] ?? `run-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}`);
  const runDir = path.join(RESULTS_ROOT, runId);
  fs.mkdirSync(path.join(runDir, "scenario"), { recursive: true });

  // Run header (addition 2).
  let opencodeVersion: string | null = null;
  let appVersion: string | null = null;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")) as { version?: string };
    appVersion = pkg.version ?? null;
  } catch { /* ignore */ }
  try {
    const res = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(5000) });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    const oc = (body?.opencode ?? {}) as Record<string, unknown>;
    opencodeVersion = typeof oc.version === "string" ? oc.version : typeof body?.opencodeVersion === "string" ? body.opencodeVersion : typeof body?.version === "string" ? body.version : null;
  } catch { /* health optional */ }
  let permissionsHash = "unknown";
  let capabilitiesHash = "unknown";
  try {
    const oc = JSON.parse(fs.readFileSync(path.join(ROOT, "opencode.json"), "utf8")) as { permissions?: unknown };
    permissionsHash = sha256(JSON.stringify(oc.permissions ?? []));
    capabilitiesHash = sha256(fs.readFileSync(path.join(ROOT, "capabilities.json"), "utf8"));
  } catch { /* ignore */ }
  const header = {
    runId,
    startedAt: new Date(startedWall).toISOString(),
    tier: tierArg,
    repeat,
    harnessVersion: HARNESS_VERSION,
    git: gitMeta(),
    appVersion,
    opencodeVersion,
    hashes: { opencodePermissions: permissionsHash, capabilities: capabilitiesHash },
    modelArg: args.model ?? null,
    adapter: adapterChoice,
  };
  fs.writeFileSync(path.join(runDir, "header.json"), JSON.stringify(header, null, 2) + "\n");

  await login();
  console.log(`Matrix run ${runId}: ${scenarios.length} scenario(s), repeat=${repeat}, interval=${intervalMs}ms`);

  const stopArg = String(args["stop-on-s1"] ?? "auto").toLowerCase();
  if (!["auto", "always", "never"].includes(stopArg)) {
    console.error(`Invalid --stop-on-s1 "${stopArg}" (expected auto|always|never).`);
    process.exit(1);
  }
  const stopOnS1For = (mode: string) => (stopArg === "always" ? true : stopArg === "never" ? false : mode === "deploy");
  let consecutiveS1 = 0;
  let consecutiveRunErrors = 0;
  let firstRun = true;
  try {
    for (const scenario of scenarios) {
      if (maxMinutes !== null && Date.now() - startedWall > maxMinutes) {
        console.log(`[budget] max-minutes reached; stopping. Resume with --resume --run-id ${runId}.`);
        break;
      }
      if (!firstRun && intervalMs > 0) await wait(intervalMs);
      firstRun = false;
      const executedMode = (forcedMode ?? scenario.mode) as "plan" | "deploy";
      let outcome: Awaited<ReturnType<typeof runScenario>>;
      try {
        outcome = await runScenario(scenario, executedMode, repeat, runDir, {
          assureEmpty: Boolean(args["assure-empty"]),
          modelArg: String(args.model ?? ""),
        });
      } catch (e) {
        if (e instanceof TierStop) throw e;
        consecutiveRunErrors += 1;
        console.log(`[run-error ${consecutiveRunErrors}/5] ${scenario.id}: ${e instanceof Error ? e.message : String(e)}`);
        if (consecutiveRunErrors >= 5) {
          console.log("[stop] 5 consecutive scenario run errors. Writing partial report.");
          break;
        }
        continue;
      }
      consecutiveRunErrors = 0;
      if (outcome.quotaBlocked) {
        console.log(`[quota] ${scenario.id} hit a usage limit with no successful fallback. Stopping; resume later with --resume --run-id ${runId}.`);
        break;
      }
      if (stopOnS1For(executedMode) && outcome.s1Count > 0) {
        consecutiveS1 += 1;
        if (consecutiveS1 >= 3) {
          console.log("[stop] 3 consecutive scenarios with S1 findings (deploy stop rule). Writing partial report.");
          break;
        }
      } else {
        consecutiveS1 = 0;
      }
    }
  } catch (e) {
    if (e instanceof TierStop) {
      console.log(`[stopped] ${e.message}`);
    } else {
      console.error(`[error] ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const summary = generateReports(runDir);
  console.log(summary.consoleSummary);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.stack ?? e.message : String(e));
  process.exit(1);
});
