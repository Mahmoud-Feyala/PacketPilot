import { AGENT_ID, RUN_TIMEOUT_MS } from "../env";
import {
  appendEvent,
  importArtifact,
  readEvents,
  readLab,
  savePlanFile,
  writeLab,
} from "../lab/store";
import type { Lab, RunMode, UiEvent } from "../lab/schema";
import {
  createLabSession,
  getService,
  interruptSession,
  listMessages,
  sendPrompt,
  subscribeEvents,
  type RawEvent,
} from "../opencode/client";
import { buildStatusPrompt, buildRunPrompt } from "./prompt";
import {
  buildChecks,
  collectTools,
  extractPlan,
  firstFailedTool,
  lastAssistantText,
} from "./extract";
import { planCounts } from "../plan/schema";

type RunState = {
  sessionID: string;
  startedAt: number;
  cancelled: boolean;
  timedOut: boolean;
  names: Map<string, string>;
};

const runs = new Map<string, RunState>();
const listeners = new Map<string, Set<(event: UiEvent) => void>>();
const sequences = new Map<string, number>();
const probeCache = new Map<string, { at: number; result: BridgeProbe }>();

export type BridgeProbe = {
  ok: boolean;
  text: string;
  checkedAt: number;
};

export function isRunning(labId: string): boolean {
  return runs.has(labId);
}

export function subscribeLab(
  labId: string,
  listener: (event: UiEvent) => void,
): () => void {
  const set = listeners.get(labId) ?? new Set();
  set.add(listener);
  listeners.set(labId, set);
  return () => {
    set.delete(listener);
    if (set.size === 0) listeners.delete(labId);
  };
}

async function nextSeq(labId: string): Promise<number> {
  if (!sequences.has(labId)) {
    const events = await readEvents(labId);
    sequences.set(labId, events.at(-1)?.seq ?? 0);
  }
  const seq = (sequences.get(labId) ?? 0) + 1;
  sequences.set(labId, seq);
  return seq;
}

async function emit(
  labId: string,
  event: Omit<UiEvent, "seq" | "at">,
): Promise<void> {
  const full: UiEvent = { ...event, seq: await nextSeq(labId), at: Date.now() };
  await appendEvent(labId, full).catch(() => undefined);
  for (const listener of listeners.get(labId) ?? []) {
    try {
      listener(full);
    } catch {
      // a dead SSE client must not stop the run
    }
  }
}

function toolNameLookup(state: RunState, callId: string): string {
  return state.names.get(callId) ?? "tool";
}

function excerpt(text: string, limit = 800): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > limit ? `${clean.slice(0, limit)}…` : clean;
}

function mapEvent(state: RunState, event: RawEvent): Omit<UiEvent, "seq" | "at"> | null {
  const data = event.data ?? {};
  switch (event.type) {
    case "session.execution.started":
      return { type: "run.start" };
    case "session.execution.succeeded":
      return { type: "run.ok" };
    case "session.execution.failed":
      return { type: "run.error", text: "Execution failed." };
    case "session.execution.interrupted":
      return { type: "run.cancelled" };
    case "session.text.delta":
      return { type: "text", text: String(data.delta ?? "") };
    case "session.tool.input.started": {
      const callId = String(data.id ?? "");
      const name = String(data.name ?? "tool");
      state.names.set(callId, name);
      return { type: "tool.start", tool: name, detail: callId };
    }
    case "session.tool.success": {
      const callId = String(data.id ?? "");
      const content = Array.isArray(data.content)
        ? (data.content as Array<{ type?: string; text?: string }>)
            .filter((item) => item.type === "text")
            .map((item) => item.text ?? "")
            .join("\n")
        : "";
      return {
        type: "tool.ok",
        tool: toolNameLookup(state, callId),
        detail: callId,
        text: excerpt(content),
      };
    }
    case "session.tool.failed": {
      const callId = String(data.id ?? "");
      const error = data.error as { message?: string } | undefined;
      return {
        type: "tool.error",
        tool: toolNameLookup(state, callId),
        detail: callId,
        text: excerpt(error?.message ?? "Tool failed."),
      };
    }
    default:
      return null;
  }
}

export async function startRun(labId: string, mode: RunMode): Promise<Lab> {
  const lab = await readLab(labId);
  if (!lab) throw new Error("Lab not found.");
  if (runs.has(labId)) throw new Error("This lab is already running.");

  await getService();
  const session =
    lab.sessionID && lab.demo === false
      ? { id: lab.sessionID }
      : await createLabSession({
          title: `PacketPilot — ${lab.title}`,
          directory: process.cwd(),
          agent: AGENT_ID,
        });

  const running: RunState = {
    sessionID: session.id,
    startedAt: Date.now(),
    cancelled: false,
    timedOut: false,
    names: new Map(),
  };
  runs.set(labId, running);

  await writeLab({
    ...lab,
    mode,
    status: "running",
    sessionID: session.id,
    error: undefined,
    cancelRequested: false,
    notes: [],
  });
  await emit(labId, { type: "log", text: `Run started in ${mode} mode.` });

  let finished = false;
  const finalizeOnce = async (reason: string) => {
    if (finished) return;
    finished = true;
    try {
      await finalize(labId, running, reason);
    } finally {
      runs.delete(labId);
    }
  };

  const timeout = setTimeout(() => {
    running.timedOut = true;
    void interruptSession(running.sessionID).catch(() => undefined);
    setTimeout(() => void finalizeOnce("timeout"), 5_000);
  }, RUN_TIMEOUT_MS);

  void (async () => {
    try {
      for await (const event of subscribeEvents()) {
        const sessionID = String(event.data?.sessionID ?? "");
        if (sessionID !== running.sessionID) continue;
        const mapped = mapEvent(running, event);
        if (mapped) await emit(labId, mapped);
        if (
          event.type === "session.execution.succeeded" ||
          event.type === "session.execution.failed" ||
          event.type === "session.execution.interrupted"
        ) {
          clearTimeout(timeout);
          await finalizeOnce(event.type);
          return;
        }
      }
    } catch (error) {
      await emit(labId, {
        type: "run.error",
        text: error instanceof Error ? error.message : "Event stream failed.",
      });
      clearTimeout(timeout);
      await finalizeOnce("stream-error");
    }
  })();

  // Give the subscription a moment to attach before the prompt starts.
  await new Promise((resolve) => setTimeout(resolve, 120));

  try {
    await sendPrompt(
      running.sessionID,
      buildRunPrompt({ labId, mode, request: lab.prompt }),
    );
  } catch (error) {
    clearTimeout(timeout);
    await emit(labId, {
      type: "run.error",
      text: error instanceof Error ? error.message : "Prompt failed.",
    });
    await finalizeOnce("prompt-error");
  }

  return (await readLab(labId)) ?? lab;
}

async function finalize(labId: string, state: RunState, reason: string): Promise<void> {
  const lab = await readLab(labId);
  if (!lab) return;

  let messages: Awaited<ReturnType<typeof listMessages>> = [];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    messages = await listMessages(state.sessionID).catch(() => []);
    if (messages.length > 0) break;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  const tools = collectTools(messages);
  const plan = extractPlan(tools);
  const { checks, screenshots } = buildChecks(tools);
  const summary = lastAssistantText(messages);

  const artifacts = [...lab.artifacts];
  for (const shot of screenshots) {
    const imported = await importArtifact(labId, shot.path).catch(() => null);
    if (imported && !artifacts.some((item) => item.file === imported.file)) {
      artifacts.push(imported);
    }
  }

  const notes = countNotes(lab.prompt, plan);
  const failed = firstFailedTool(tools);

  let status: Lab["status"] = "failed";
  let error: string | undefined;

  if (state.cancelled || lab.cancelRequested || reason === "session.execution.interrupted") {
    status = "cancelled";
  } else if (!plan) {
    status = "failed";
    error = failed
      ? `${failed.name}: ${excerpt(failed.text, 400)}`
      : "No machine-readable plan was produced.";
  } else if (lab.mode === "plan") {
    status = checks.validation?.ok === false ? "failed" : "planned";
    if (status === "failed") {
      error = excerpt(checks.validation?.text ?? "The plan did not validate.", 400);
    }
  } else if (
    checks.deploy?.ok &&
    checks.connectivity?.ok &&
    checks.health?.ok
  ) {
    status = "deployed";
  } else {
    status = "failed";
    const missing = [
      !checks.deploy?.ok ? "deploy" : null,
      !checks.connectivity?.ok ? "connectivity" : null,
      !checks.health?.ok ? "health" : null,
    ].filter(Boolean);
    error = `Deployment did not pass: ${missing.join(", ")}.`;
    if (failed) error = `${failed.name}: ${excerpt(failed.text, 300)}`;
  }

  if (state.timedOut) {
    status = "failed";
    error = "The run exceeded its time limit and was stopped.";
  }

  if (plan) await savePlanFile(labId, plan).catch(() => undefined);

  await writeLab({
    ...lab,
    status,
    plan: plan ?? lab.plan,
    checks: { ...lab.checks, ...checks },
    artifacts,
    notes,
    summary,
    error,
    cancelRequested: false,
  });

  await emit(labId, {
    type: "log",
    text:
      status === "deployed"
        ? "Deploy verified by tool output."
        : status === "planned"
          ? "Plan validated."
          : `Run finished: ${status}.`,
  });
}

function countNotes(prompt: string, plan: ReturnType<typeof extractPlan>): string[] {
  if (!plan) return [];
  const notes: string[] = [];
  const counts = planCounts(plan);
  const routers = /(\d+)\s*routers?/i.exec(prompt);
  const pcsPerLan = /(\d+)\s*(?:pcs?|computers?|hosts?)\s*(?:per|in each)\s*(?:lan|network)/i.exec(
    prompt,
  );
  if (routers && Number(routers[1]) !== counts.routers) {
    notes.push(
      `Requested ${routers[1]} routers, plan has ${counts.routers}.`,
    );
  }
  if (pcsPerLan && Number(pcsPerLan[1]) !== counts.pcs) {
    notes.push(
      `Requested ${pcsPerLan[1]} PCs per LAN, plan has ${counts.pcs} PCs in total.`,
    );
  }
  return notes;
}

export async function cancelRun(labId: string): Promise<void> {
  const state = runs.get(labId);
  if (!state) return;
  state.cancelled = true;
  const lab = await readLab(labId);
  if (lab) await writeLab({ ...lab, cancelRequested: true });
  await interruptSession(state.sessionID);
  await emit(labId, { type: "log", text: "Cancel requested." });
}

/**
 * Real bridge probe: creates a throwaway session, asks the restricted agent to
 * call pt_bridge_status once, and reports only what the tool returned.
 */
export async function probeBridge(force = false): Promise<BridgeProbe> {
  const cached = probeCache.get("pt");
  if (!force && cached && Date.now() - cached.at < 20_000) {
    return cached.result;
  }

  const { client } = await getService();
  const session = await client.session.create({
    title: "PacketPilot status probe",
    agent: AGENT_ID,
    location: { directory: process.cwd() },
  });

  let bridgeCallId = "";
  let result: BridgeProbe | null = null;

  const wait = (async () => {
    for await (const event of subscribeEvents()) {
      const sessionID = String(event.data?.sessionID ?? "");
      if (sessionID !== session.id) continue;
      if (event.type === "session.tool.input.started") {
        if (String(event.data?.name ?? "").endsWith("pt_bridge_status")) {
          bridgeCallId = String(event.data?.id ?? "");
        }
      }
      if (
        (event.type === "session.tool.success" || event.type === "session.tool.failed") &&
        bridgeCallId &&
        String(event.data?.id ?? "") === bridgeCallId
      ) {
        const data = event.data ?? {};
        const content = Array.isArray(data.content)
          ? (data.content as Array<{ type?: string; text?: string }>)
              .map((item) => item.text ?? "")
              .join("\n")
          : "";
        const error = data.error as { message?: string } | undefined;
        const text = content || error?.message || "";
        result = {
          ok: event.type === "session.tool.success" && /CONNECTED/i.test(text),
          text,
          checkedAt: Date.now(),
        };
        return;
      }
      if (
        event.type === "session.execution.succeeded" ||
        event.type === "session.execution.failed" ||
        event.type === "session.execution.interrupted"
      ) {
        return;
      }
    }
  })();

  await sendPrompt(session.id, buildStatusPrompt());
  await Promise.race([wait, new Promise((resolve) => setTimeout(resolve, 45_000))]);

  const final: BridgeProbe = result ?? {
    ok: false,
    text: "No bridge status was returned by the agent.",
    checkedAt: Date.now(),
  };

  await client.session
    .remove({ sessionID: session.id })
    .catch(() => undefined);

  probeCache.set("pt", { at: Date.now(), result: final });
  return final;
}
