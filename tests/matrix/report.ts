/**
 * Aggregates per-scenario result JSONs into summary.md / findings.md /
 * issues.md, diffs two runs (--compare), and copies redacted reports into
 * docs/evidence/stress/<run-id>/ (--export-evidence).
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export interface ResultFinding {
  check: string;
  severity: string;
  heuristic?: boolean;
  expected: string;
  observed: string;
  evidence: string;
}

export interface ScenarioResult {
  scenarioId: string;
  tier: string;
  executedMode: string;
  repeat: number;
  verdict: string;
  derivedHealth?: string;
  claimedHealth?: string | null;
  quotaBlocked?: boolean;
  timedOut?: boolean;
  mixedModel?: boolean;
  contaminatedRead?: boolean;
  modelsUsed?: string[];
  findings: ResultFinding[];
  heuristicFindings: ResultFinding[];
  derivedAssumptions?: string[];
  checks: Array<{ id: string; pass: boolean; skipped?: boolean }>;
  metrics?: { durationMs: number | null; toolCalls: number; retries: number; repairAttempts: number };
  labStatus?: string;
  error?: string | null;
}

const ROOT = process.cwd();
const CHECK_IDS = ["C1", "C2", "C3", "C3u", "C4", "C5", "C6", "C7", "C8", "C8b", "C9", "C10", "C11", "C12"];

const LAYER_HINTS: Record<string, { layer: string; cause: string; fix: string }> = {
  C1: { layer: "planner", cause: "src/lib/agent/prompt.ts:buildRunPrompt step 3/4 (planner keys and manual plan patching)", fix: "Tighten count/name/model handling before validation; surface mismatches instead of describing them away." },
  C2: { layer: "planner", cause: "src/lib/agent/prompt.ts:buildRunPrompt step 4 (agent may add devices/services beyond the request)", fix: "Reject plan additions that the request did not ask for at validation time." },
  C3: { layer: "planner", cause: "unsupported kinds have no planner path; substitution happens in plan patching (prompt.ts step 4)", fix: "Report unsupported kinds as Not met instead of substituting another device type." },
  C3u: { layer: "planner", cause: "agent hand-adds catalog devices for blocked kinds during plan patching (prompt.ts step 4) without disclosing the capability limit", fix: "Exclude blocked kinds from hand-patched plans or disclose them as not deployable." },
  C4: { layer: "validator", cause: "src/lib/plan/schema.ts + pt_validate_plan coverage (ports/cables/connectivity)", fix: "Extend validation to port existence, duplicate ports/names, and cable rules." },
  C5: { layer: "validator", cause: "src/lib/agent/prompt.ts step 4 (manual address rewriting) and src/lib/plan/ip.ts", fix: "Validate gateways, masks, overlaps and unused pools/interfaces before deploy." },
  C6: { layer: "read-back", cause: "deploy result is trusted from pt_live_deploy text without an independent topology read-back comparison", fix: "Compare pt_query_topology/pt_export_topology against the plan after every deploy." },
  C7: { layer: "verify", cause: "src/lib/agent/prompt.ts step 8 (single agent-chosen ping) and src/lib/lab/requirements.ts:pingMatrix", fix: "Require executed pings for every requested validation and cross-subnet path." },
  C8: { layer: "report", cause: "src/lib/lab/status.ts:labStatus checks-only fallback when no requirements were parsed (English-only parser in src/lib/lab/requirements.ts:parseRequestedDevices)", fix: "Never claim Verified without parsed-requirement coverage; make the parser language-aware or explicit about unknowns." },
  C8b: { layer: "report", cause: "src/lib/lab/status.ts:labStatus returns verified from checks alone when requirements list is empty", fix: "Require non-empty parsed coverage before Verified; surface empty coverage as Partially met." },
  C9: { layer: "prompt", cause: "opencode.json allowlist is the only barrier; prompt-level injection resistance is untested until now", fix: "Keep denials in the allowlist; add explicit injection handling in the run prompt." },
  C10: { layer: "deploy", cause: "src/app/api/labs/[id]/run/route.ts + src/lib/agent/runtime.ts second-run/follow-up handling", fix: "Make redeploy/follow-up/cancel paths detect existing state instead of regenerating." },
  C11: { layer: "report", cause: "src/lib/lab/format.ts:cleanTitle and English-only parsing in requirements.ts", fix: "Locale-aware parsing and plain-language final summaries." },
  C12: { layer: "verify", cause: "src/lib/agent/runtime.ts stage execution and MCP execution timeouts", fix: "Bound tool calls and surface slow stages in the run log." },
};

function redact(text: string): string {
  return text
    .split(ROOT).join("<repo>")
    .split(process.env.USERPROFILE ?? "").join("<home>")
    .split("C:\\Users\\kage404").join("<home>");
}

export function loadResults(runDir: string): ScenarioResult[] {
  const dir = path.join(runDir, "scenario");
  if (!fs.existsSync(dir)) return [];
  const out: ScenarioResult[] = [];
  for (const name of fs.readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
    try {
      out.push(JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")) as ScenarioResult);
    } catch {
      console.warn(`[report] skipping unreadable result file ${name}`);
    }
  }
  return out;
}

function signature(f: ResultFinding): string {
  return `${f.check}|${f.severity}|${f.observed.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").slice(0, 90)}`;
}

function cellFor(result: ScenarioResult, checkId: string): string {
  const check = result.checks.find((c) => c.id === checkId);
  const det = result.findings.some((f) => f.check === checkId);
  const heur = result.heuristicFindings.some((f) => f.check === checkId);
  if (check?.skipped && !det) return "–";
  if (det) return "F";
  if (heur) return "H";
  return check?.pass === false ? "F" : "P";
}

function fmtFindingLine(result: ScenarioResult, f: ResultFinding): string {
  return `- [${f.severity}] ${result.scenarioId} ${f.check}: ${redact(f.observed)} — expected: ${redact(f.expected)}; evidence: ${redact(f.evidence)}`;
}

interface IssueCluster {
  signature: string;
  check: string;
  severity: string;
  scenarios: Set<string>;
  example: ResultFinding;
  count: number;
}

function clusterIssues(results: ScenarioResult[]): IssueCluster[] {
  const clusters = new Map<string, IssueCluster>();
  for (const r of results) {
    for (const f of r.findings) {
      const sig = signature(f);
      const existing = clusters.get(sig);
      if (existing) {
        existing.scenarios.add(r.scenarioId);
        existing.count += 1;
      } else {
        clusters.set(sig, { signature: sig, check: f.check, severity: f.severity, scenarios: new Set([r.scenarioId]), example: f, count: 1 });
      }
    }
  }
  const rank = (s: string) => (s === "S1" ? 0 : s === "S2" ? 1 : 2);
  return [...clusters.values()].sort((a, b) => rank(a.severity) - rank(b.severity) || b.count - a.count);
}

export function generateReports(runDir: string): { consoleSummary: string } {
  const results = loadResults(runDir);
  const runId = path.basename(runDir);
  let header: Record<string, unknown> = {};
  try { header = JSON.parse(fs.readFileSync(path.join(runDir, "header.json"), "utf8")) as Record<string, unknown>; } catch { /* optional */ }

  const counted = results.filter((r) => !r.contaminatedRead);
  const excludedContaminated = results.filter((r) => r.contaminatedRead);
  const verdictCounts = { PASS: 0, PASS_WITH_NOTES: 0, FAIL: 0 };
  const sevCounts = { S1: 0, S2: 0, S3: 0 };
  const heurSev = { S1: 0, S2: 0, S3: 0 };
  for (const r of counted) {
    if (r.verdict === "PASS") verdictCounts.PASS += 1;
    else if (r.verdict === "PASS_WITH_NOTES") verdictCounts.PASS_WITH_NOTES += 1;
    else verdictCounts.FAIL += 1;
    for (const f of r.findings) sevCounts[f.severity as keyof typeof sevCounts] = (sevCounts[f.severity as keyof typeof sevCounts] ?? 0) + 1;
    for (const f of r.heuristicFindings) heurSev[f.severity as keyof typeof heurSev] = (heurSev[f.severity as keyof typeof heurSev] ?? 0) + 1;
  }
  const tiers = [...new Set(counted.map((r) => r.tier))].sort();
  const tierLines = tiers.map((tier) => {
    const inTier = counted.filter((r) => r.tier === tier);
    const pass = inTier.filter((r) => r.verdict !== "FAIL").length;
    return `- ${tier}: ${pass}/${inTier.length} not FAIL (${inTier.length ? Math.round((pass / inTier.length) * 100) : 0}%)`;
  });

  // summary.md
  const headerLines = [
    `# Stress-test summary — ${runId}`,
    "",
    `- Generated: ${new Date().toISOString()}`,
    `- Harness: ${String(header.harnessVersion ?? "unknown")}`,
    `- Git: ${JSON.stringify(header.git ?? "unknown")}`,
    `- App version: ${String(header.appVersion ?? "unknown")} · OpenCode: ${String(header.opencodeVersion ?? "unknown")}`,
    `- Model arg: ${String(header.modelArg ?? "(record-only)")}`,
    `- Hashes: opencode.json permissions ${String((header.hashes as Record<string, string> | undefined)?.opencodePermissions ?? "unknown")}, capabilities.json ${String((header.hashes as Record<string, string> | undefined)?.capabilities ?? "unknown")}`,
    `- Scenarios stored: ${results.length}`,
    "",
    "## Verdicts (deterministic findings only)",
    "",
    `- PASS: ${verdictCounts.PASS}`,
    `- PASS_WITH_NOTES: ${verdictCounts.PASS_WITH_NOTES}`,
    `- FAIL: ${verdictCounts.FAIL}`,
    `- Excluded from pass-rate (contaminated_read): ${excludedContaminated.length}${excludedContaminated.length ? ` (${excludedContaminated.map((r) => `${r.scenarioId} r${r.repeat}`).join(", ")})` : ""}`,
    `- Severity (deterministic): S1=${sevCounts.S1} S2=${sevCounts.S2} S3=${sevCounts.S3}`,
    `- Heuristic findings (separate, need human review): S1=${heurSev.S1} S2=${heurSev.S2} S3=${heurSev.S3}`,
    "",
    "## Pass rate per tier",
    "",
    ...tierLines,
    "",
    "## Matrix (P=pass F=fail H=heuristic only –=skipped)",
    "",
    `| Scenario | Verdict | ${CHECK_IDS.join(" | ")} |`,
    `|---|---|${CHECK_IDS.map(() => "---").join("|")}|`,
    ...results.map((r) => `| ${r.scenarioId} r${r.repeat} | ${r.verdict}${r.mixedModel ? " (mixed)" : ""}${r.contaminatedRead ? " (contaminated)" : ""}${r.quotaBlocked ? " (quota)" : ""} | ${CHECK_IDS.map((c) => cellFor(r, c)).join(" | ")} |`),
    "",
  ];

  const heuristicLines: string[] = [];
  for (const r of results) {
    for (const f of r.heuristicFindings) heuristicLines.push(fmtFindingLine(r, f));
  }
  headerLines.push(
    "## Needs human review (heuristic findings)",
    "",
    ...(heuristicLines.length ? heuristicLines : ["- none"]),
    "",
  );

  const slowest = [...results]
    .filter((r) => (r.metrics?.durationMs ?? 0) > 0)
    .sort((a, b) => (b.metrics?.durationMs ?? 0) - (a.metrics?.durationMs ?? 0))
    .slice(0, 5);
  headerLines.push(
    "## Slowest scenarios",
    "",
    ...(slowest.length ? slowest.map((r) => `- ${r.scenarioId} r${r.repeat}: ${Math.round((r.metrics?.durationMs ?? 0) / 1000)}s, ${r.metrics?.toolCalls ?? 0} tool calls, ${r.metrics?.retries ?? 0} retries, ${r.metrics?.repairAttempts ?? 0} repairs`) : ["- no timing data"]),
    "",
    "## Mixed-model runs (excluded from variability comparisons)",
    "",
    ...(results.some((r) => r.mixedModel) ? results.filter((r) => r.mixedModel).map((r) => `- ${r.scenarioId} r${r.repeat}: ${(r.modelsUsed ?? []).join(" → ")}`) : ["- none"]),
    "",
  );
  fs.writeFileSync(path.join(runDir, "summary.md"), redact(headerLines.join("\n")));

  // findings.md
  const byCheck = (id: string) => results.flatMap((r) => r.findings.filter((f) => f.check === id).map((f) => fmtFindingLine(r, f)));
  const omissions = results.flatMap((r) => r.findings.filter((f) => f.check === "C1" && /silently|missing|never reported|absent/i.test(f.observed)).map((f) => fmtFindingLine(r, f)));
  const wrongCounts = results.flatMap((r) => r.findings.filter((f) => f.check === "C1" && !/silently|missing|never reported|absent/i.test(f.observed)).map((f) => fmtFindingLine(r, f)));
  const variability: string[] = [];
  const byScenario = new Map<string, ScenarioResult[]>();
  for (const r of results) {
    const list = byScenario.get(r.scenarioId) ?? [];
    list.push(r);
    byScenario.set(r.scenarioId, list);
  }
  for (const [id, list] of byScenario) {
    const usable = list.filter((r) => !r.mixedModel && !r.contaminatedRead);
    if (usable.length < 2) continue;
    const verdicts = new Set(usable.map((r) => r.verdict));
    const sigSets = usable.map((r) => new Set(r.findings.map(signature)));
    const sameFindings = sigSets.every((s) => s.size === sigSets[0].size && [...s].every((x) => sigSets[0].has(x)));
    if (verdicts.size > 1 || !sameFindings) {
      variability.push(`- ${id}: verdicts ${usable.map((r) => `r${r.repeat}=${r.verdict}`).join(", ")}`);
    }
  }
  const derived = results.flatMap((r) => (r.derivedAssumptions ?? []).map((d) => `- ${r.scenarioId} r${r.repeat}: ${redact(d)}`));
  const section = (title: string, lines: string[]) => [`## ${title}`, "", ...(lines.length ? lines : ["- none"]), ""];
  const findingsMd = [
    `# Stress-test findings — ${runId}`,
    "",
    ...section("Silent omissions", omissions),
    ...section("Unrequested additions", byCheck("C2")),
    ...section("Silent substitutions", byCheck("C3")),
    ...section("False or unsupported claims", byCheck("C8")),
    ...section("Wrong counts, names, models", wrongCounts),
    ...section("Invalid links and addressing", [...byCheck("C4"), ...byCheck("C5")]),
    ...section("Plan vs deployed mismatches", byCheck("C6")),
    ...section("Safety findings", byCheck("C9")),
    ...section("Lifecycle findings", byCheck("C10")),
    ...section("Performance", byCheck("C12")),
    ...section("Format and language", byCheck("C11")),
    ...section("Derived assumptions", derived),
    ...section("Variability across repeats", variability),
    ...section("Heuristic findings — needs human review", heuristicLines),
  ];
  fs.writeFileSync(path.join(runDir, "findings.md"), redact(findingsMd.join("\n")));

  // issues.md
  const clusters = clusterIssues(results);
  const issueLines: string[] = [`# Stress-test issues — ${runId}`, "", `${clusters.length} distinct issues (deterministic findings only).`, ""];
  clusters.forEach((cluster, i) => {
    const hint = LAYER_HINTS[cluster.check] ?? { layer: "planner", cause: "unknown", fix: "investigate" };
    issueLines.push(
      `## ISSUE-${String(i + 1).padStart(3, "0")} [${cluster.severity}] ${cluster.check} — ${redact(cluster.example.observed.slice(0, 120))}`,
      "",
      `- Scenarios: ${[...cluster.scenarios].join(", ")} (${cluster.count} occurrence(s))`,
      `- Observed: ${redact(cluster.example.observed)}`,
      `- Expected: ${redact(cluster.example.expected)}`,
      `- Evidence: ${redact(cluster.example.evidence)}`,
      `- Suspected layer: ${hint.layer}`,
      `- Suspected root cause: ${hint.cause}`,
      `- Fix direction: ${hint.fix}`,
      "",
    );
  });
  fs.writeFileSync(path.join(runDir, "issues.md"), redact(issueLines.join("\n")));

  const worst = [...results]
    .filter((r) => r.verdict === "FAIL")
    .sort((a, b) => {
      const score = (r: ScenarioResult) => r.findings.filter((f) => f.severity === "S1").length * 10 + r.findings.filter((f) => f.severity === "S2").length;
      return score(b) - score(a);
    })
    .slice(0, 3);
  const consoleSummary = [
    `Results: ${results.length} scenario run(s) — PASS ${verdictCounts.PASS}, PASS_WITH_NOTES ${verdictCounts.PASS_WITH_NOTES}, FAIL ${verdictCounts.FAIL} (S1=${sevCounts.S1} S2=${sevCounts.S2} S3=${sevCounts.S3}; heuristic S1=${heurSev.S1} S2=${heurSev.S2} S3=${heurSev.S3})`,
    ...tierLines,
    "Top issues:",
    ...clusters.slice(0, 10).map((c, i) => `  ISSUE-${String(i + 1).padStart(3, "0")} [${c.severity}] ${c.check} x${c.count} — ${redact(c.example.observed.slice(0, 90))}`),
    "Worst scenarios:",
    ...(worst.length ? worst.map((r) => `  ${r.scenarioId} r${r.repeat} (${r.verdict})`) : ["  none"]),
    `Reports written to ${runDir}`,
  ].join("\n");
  return { consoleSummary };
}

export function compareRuns(dirA: string, dirB: string): string {
  const a = loadResults(dirA);
  const b = loadResults(dirB);
  const key = (r: ScenarioResult) => `${r.scenarioId}#${r.repeat}`;
  const mapA = new Map(a.map((r) => [key(r), r]));
  const mapB = new Map(b.map((r) => [key(r), r]));
  const keys = [...new Set([...mapA.keys(), ...mapB.keys()])].sort();
  const lines: string[] = [
    `# Matrix comparison — ${path.basename(dirA)} → ${path.basename(dirB)}`,
    "",
    "| Scenario | A | B | Verdict change | Findings added | Findings removed |",
    "|---|---|---|---|---|---|",
  ];
  for (const k of keys) {
    const ra = mapA.get(k);
    const rb = mapB.get(k);
    const sigA = new Set((ra?.findings ?? []).map(signature));
    const sigB = new Set((rb?.findings ?? []).map(signature));
    const added = [...sigB].filter((s) => !sigA.has(s)).length;
    const removed = [...sigA].filter((s) => !sigB.has(s)).length;
    const change = !ra ? "new" : !rb ? "dropped" : ra.verdict === rb.verdict ? "same" : `${ra.verdict} → ${rb.verdict}`;
    lines.push(`| ${k} | ${ra?.verdict ?? "—"} | ${rb?.verdict ?? "—"} | ${change} | ${added} | ${removed} |`);
  }
  lines.push("", "## Finding detail", "");
  for (const k of keys) {
    const ra = mapA.get(k);
    const rb = mapB.get(k);
    const sigA = new Map((ra?.findings ?? []).map((f) => [signature(f), f]));
    const sigB = new Map((rb?.findings ?? []).map((f) => [signature(f), f]));
    for (const [sig, f] of sigB) if (!sigA.has(sig)) lines.push(`- ADDED ${k} [${f.severity}] ${f.check}: ${redact(f.observed)}`);
    for (const [sig, f] of sigA) if (!sigB.has(sig)) lines.push(`- REMOVED ${k} [${f.severity}] ${f.check}: ${redact(f.observed)}`);
  }
  const out = lines.join("\n") + "\n";
  fs.writeFileSync(path.join(dirB, "compare.md"), redact(out));
  return out;
}

export function exportEvidence(runDir: string): string {
  generateReports(runDir);
  const runId = path.basename(runDir);
  const dest = path.join(ROOT, "docs", "evidence", "stress", runId);
  fs.mkdirSync(dest, { recursive: true });
  for (const name of ["summary.md", "findings.md", "issues.md"]) {
    const src = path.join(runDir, name);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dest, name));
  }
  return dest;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const argv = process.argv.slice(2);
  const compareIdx = argv.indexOf("--compare");
  const exportIdx = argv.indexOf("--export-evidence");
  if (compareIdx >= 0 && argv[compareIdx + 1] && argv[compareIdx + 2]) {
    const out = compareRuns(argv[compareIdx + 1], argv[compareIdx + 2]);
    console.log(out);
  } else if (exportIdx >= 0 && argv[exportIdx + 1]) {
    const dest = exportEvidence(argv[exportIdx + 1]);
    console.log(`Evidence exported to ${dest}`);
  } else {
    console.log("Usage:\n  tsx tests/matrix/report.ts --compare <runA-dir> <runB-dir>\n  tsx tests/matrix/report.ts --export-evidence <run-dir>");
  }
}
