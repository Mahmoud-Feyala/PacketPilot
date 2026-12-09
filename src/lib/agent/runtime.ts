import fs from "node:fs/promises";
import path from "node:path";
import { AGENT_ID, ARTIFACTS_DIR, PRIMARY_MODEL, RUN_TIMEOUT_MS } from "../env";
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
  getService,
  interruptSession,
  listMessages,
  sendPrompt,
  subscribeEvents,
  type RawEvent,
} from "../opencode/client";
import {
  createSessionTryingModels,
  formatModel,
  isUsageLimitError,
  messageUsageLimit,
  ModelFallbackRouter,
  switchToNextModel,
  type ModelRef,
} from "../opencode/fallback";
import { buildStatusPrompt, buildRunPrompt } from "./prompt";
import {
  buildChecks,
  collectTools,
  extractConfigurations,
  extractPlan,
  extractSavedProjectPath,
  firstFailedTool,
  isBridgeConnected,
  isDeploymentVerified,
  isDuplicateNameFailure,
  findTool,
  isPlanValidated,
  lastAssistantText,
} from "./extract";
import { planCounts } from "../plan/schema";
import { intToIpv4, parseCidr } from "../plan/ip";
import { en } from "../i18n/en";

type RunState = {
  sessionID: string;
  startedAt: number;
  cancelled: boolean;
  timedOut: boolean;
  names: Map<string, string>;
  failure?: string;
  router: ModelFallbackRouter;
  promptText: string;
  /** True between a limit-triggered switch and the next execution start, so
   * the duplicate failure signals of the old execution are not re-handled. */
  recoveryPending: boolean;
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

function switchedMessage(from: ModelRef, to: ModelRef): string {
  return en.errors.modelSwitched
    .replace("{from}", formatModel(from))
    .replace("{to}", formatModel(to));
}

function eventErrorText(event: RawEvent): string {
  const data = event.data ?? {};
  const error = data.error as { message?: unknown } | string | undefined;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && typeof error.message === "string") {
    return error.message;
  }
  return typeof data.message === "string" ? data.message : "";
}

/** A step/execution failure that means the model itself is out of usage. */
function isLimitFailure(
  event: RawEvent,
  mapped: Omit<UiEvent, "seq" | "at"> | null,
): boolean {
  if (
    event.type !== "session.execution.failed" &&
    event.type !== "session.step.failed"
  ) {
    return false;
  }
  return isUsageLimitError(mapped?.text ?? eventErrorText(event));
}

function mapEvent(state: RunState, event: RawEvent): Omit<UiEvent, "seq" | "at"> | null {
  const data = event.data ?? {};
  switch (event.type) {
    case "session.execution.started":
      return { type: "run.start" };
    case "session.execution.succeeded":
      return { type: "run.ok" };
    case "session.execution.failed": {
      const error = data.error as { message?: unknown } | string | undefined;
      const message =
        typeof error === "string"
          ? error
          : error &&
              typeof error === "object" &&
              typeof error.message === "string"
            ? error.message
            : typeof data.message === "string"
              ? data.message
            : en.errors.openCodeExecutionMissingMessage;
      state.failure = excerpt(message);
      return { type: "run.error", text: state.failure };
    }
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
    case "session.tool.called": {
      const callId = String(data.id ?? "");
      const input = data.input;
      return {
        type: "tool.input",
        tool: toolNameLookup(state, callId),
        detail: callId,
        text:
          input && typeof input === "object"
            ? excerpt(JSON.stringify(input, null, 2), 2_400)
            : "",
      };
    }
    case "session.tool.progress": {
      const progress = data.metadata;
      return {
        type: "tool.progress",
        tool: toolNameLookup(state, String(data.id ?? "")),
        detail: String(data.id ?? ""),
        text:
          progress && typeof progress === "object"
            ? excerpt(JSON.stringify(progress, null, 2), 1_200)
            : String(progress ?? ""),
      };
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

/** Keep the topology and device configurations current during a run. */
async function syncLiveLab(
  labId: string,
  sessionID: string,
  callId: string,
): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    let messages: Awaited<ReturnType<typeof listMessages>>;
    try {
      messages = await listMessages(sessionID);
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 250));
      continue;
    }
    const tools = collectTools(messages);
    if (!tools.some((tool) => tool.callId === callId && tool.status === "completed")) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      continue;
    }
    const lab = await readLab(labId);
    if (!lab) return;
    const plan = extractPlan(tools) ?? lab.plan;
    const configurations = extractConfigurations(tools, plan);
    if (
      JSON.stringify(lab.plan) === JSON.stringify(plan) &&
      JSON.stringify(lab.configurations) === JSON.stringify(configurations)
    ) {
      return;
    }
    await writeLab({ ...lab, plan, configurations });
    await emit(labId, { type: "lab.update" });
    return;
  }
  const reason =
    lastError instanceof Error
      ? lastError.message
      : "OpenCode did not publish the completed tool result in time.";
  throw new Error(`Could not refresh live lab data: ${reason}`);
}

export async function startRun(labId: string, mode: RunMode): Promise<Lab> {
  const lab = await readLab(labId);
  if (!lab) throw new Error("Lab not found.");
  if (runs.has(labId)) throw new Error("This lab is already running.");

  await getService();
  // The bridge cannot create directories; create the lab artifact folder so
  // pt_save_project can save into the requested path instead of falling back.
  await fs.mkdir(path.join(ARTIFACTS_DIR, "labs", labId), { recursive: true }).catch(() => undefined);
  const promptText = buildRunPrompt({ labId, mode, request: lab.prompt });
  const router = new ModelFallbackRouter();
  let sessionID: string;
  let createdOnFallback: ModelRef | null = null;
  if (lab.sessionID && lab.demo === false) {
    sessionID = lab.sessionID;
  } else {
    const created = await createSessionTryingModels(
      {
        title: `PacketPilot — ${lab.title}`,
        directory: process.cwd(),
        agent: AGENT_ID,
      },
      router,
    );
    sessionID = created.id;
    if (formatModel(created.model) !== formatModel(PRIMARY_MODEL)) {
      createdOnFallback = created.model;
    }
  }

  const running: RunState = {
    sessionID,
    startedAt: Date.now(),
    cancelled: false,
    timedOut: false,
    names: new Map(),
    router,
    promptText,
    recoveryPending: false,
  };
  runs.set(labId, running);

  await writeLab({
    ...lab,
    mode,
    status: "running",
    sessionID,
    error: undefined,
    summary: undefined,
    cancelRequested: false,
    notes: [],
    checks: {},
  });
  await emit(labId, { type: "log", text: `Run started in ${mode} mode.` });
  if (createdOnFallback) {
    await emit(labId, {
      type: "log",
      text: switchedMessage(PRIMARY_MODEL, createdOnFallback),
    });
  }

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

  /**
   * The current model reported a usage limit: switch the same session to the
   * next fallback model and re-send the prompt. True means "handled, keep
   * waiting"; false means the chain is exhausted and the run should fail.
   */
  const recoverFromLimit = async (): Promise<boolean> => {
    if (finished || running.cancelled) return false;
    if (running.recoveryPending) return true;
    running.recoveryPending = true;
    const switched = await switchToNextModel(running.sessionID, router).catch(
      () => null,
    );
    if (!switched) {
      running.recoveryPending = false;
      await emit(labId, { type: "log", text: en.errors.modelFallbackUnavailable });
      return false;
    }
    running.failure = undefined;
    await emit(labId, {
      type: "log",
      text: switchedMessage(switched.from, switched.to),
    });
    try {
      await sendPrompt(running.sessionID, promptText);
    } catch (error) {
      running.recoveryPending = false;
      if (isUsageLimitError(error)) return recoverFromLimit();
      await emit(labId, {
        type: "run.error",
        text: error instanceof Error ? error.message : "Prompt failed.",
      });
      clearTimeout(timeout);
      await finalizeOnce("prompt-error");
      return false;
    }
    return true;
  };

  void (async () => {
    try {
      for await (const event of subscribeEvents()) {
        const sessionID = String(event.data?.sessionID ?? "");
        if (sessionID !== running.sessionID) continue;
        if (event.type === "session.execution.started") {
          running.recoveryPending = false;
        }
        const mapped = mapEvent(running, event);
        if (!running.cancelled && isLimitFailure(event, mapped)) {
          const recovered = await recoverFromLimit();
          if (recovered) continue;
        }
        if (mapped) await emit(labId, mapped);
        if (
          mapped?.type === "tool.ok" &&
          /pt_(plan_topology|validate_plan|live_deploy|full_build|generate_configs|cli)$/.test(
            mapped.tool ?? "",
          )
        ) {
          void syncLiveLab(labId, running.sessionID, mapped.detail ?? "").catch(
            async (error: unknown) => {
              await emit(labId, {
                type: "log",
                text: error instanceof Error ? error.message : "Could not refresh live lab data.",
              });
            },
          );
        }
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

  void sendPrompt(running.sessionID, promptText).catch(
    async (error: unknown) => {
      if (finished) return;
      if (isUsageLimitError(error) && (await recoverFromLimit())) return;
      clearTimeout(timeout);
      await emit(labId, {
        type: "run.error",
        text: error instanceof Error ? error.message : "Prompt failed.",
      });
      await finalizeOnce("prompt-error");
    },
  );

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
  let configurations = extractConfigurations(tools, plan);
  const { checks: rawChecks, screenshots } = buildChecks(tools, plan);
  const checks = { ...rawChecks };
  // A failed deploy means the connectivity/health output belongs to whatever
  // was already on the canvas, not to this plan. Do not present it as proof.
  if (checks.deploy && !checks.deploy.ok) {
    delete checks.connectivity;
    delete checks.pings;
    delete checks.health;
  }
  if (!isDeploymentVerified(checks)) {
    configurations = configurations.filter(
      (configuration) => configuration.source !== "running",
    );
  }
  const summary = lastAssistantText(messages);

  const artifacts = [...lab.artifacts];
  if (lab.mode === "deploy" && isDeploymentVerified(checks)) {
    const projectPath = extractSavedProjectPath(tools);
    if (projectPath) {
      try {
        const project = await importArtifact(labId, projectPath);
        if (project) {
          const existingIndex = artifacts.findIndex((item) => item.file === project.file);
          if (existingIndex >= 0) artifacts[existingIndex] = project;
          else artifacts.push(project);
        } else {
          await emit(labId, {
            type: "log",
            text: "Packet Tracer returned a .pkt file that was empty, unavailable, or outside this lab's artifact directory; it was not served.",
          });
        }
      } catch (error) {
        await emit(labId, {
          type: "log",
          text: `Could not attach the saved .pkt project: ${
            error instanceof Error ? error.message : "unknown import error"
          }`,
        });
      }
    } else {
      await emit(labId, {
        type: "log",
        text: "Deployment was verified, but Packet Tracer did not confirm an automatic .pkt save.",
      });
    }
  }
  for (const shot of screenshots) {
    if (
      shot.purpose === "topology" &&
      (!checks.validation?.ok ||
        (lab.mode === "deploy" && !checks.deploy?.ok))
    ) {
      continue;
    }
    if (shot.purpose === "connectivity" && !checks.connectivity?.ok) continue;
    if (shot.purpose === "configuration" && !isDeploymentVerified(checks)) continue;
    let imported: Awaited<ReturnType<typeof importArtifact>>;
    try {
      imported = await importArtifact(labId, shot.path, shot.purpose, shot.device);
    } catch (error) {
      await emit(labId, {
        type: "log",
        text: `Could not attach ${shot.purpose} screenshot: ${
          error instanceof Error ? error.message : "unknown import error"
        }`,
      });
      continue;
    }
    if (!imported) {
      await emit(labId, {
        type: "log",
        text: `Skipped ${shot.purpose} screenshot because its file was unavailable or outside this lab's artifact directory.`,
      });
      continue;
    }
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
      : state.failure ?? "No machine-readable plan was produced.";
  } else if (lab.mode === "plan") {
    status = isPlanValidated(checks) ? "planned" : "failed";
    if (status === "failed") {
      error = excerpt(
        checks.validation?.text ?? "The plan was not validated.",
        400,
      );
    }
  } else if (isDeploymentVerified(checks)) {
    status = "deployed";
  } else {
    status = "failed";
    const missing = [
      checks.bridge?.ok !== true ? "bridge" : null,
      !isPlanValidated(checks) ? "validation" : null,
      !checks.deploy?.ok ? "deploy" : null,
      !checks.connectivity?.ok ? "connectivity" : null,
      !checks.health?.ok ? "health" : null,
    ].filter(Boolean);
    error = `Deployment did not pass: ${missing.join(", ")}.`;
    if (checks.bridge && !checks.bridge.ok) {
      error = excerpt(checks.bridge.text || en.errors.pt, 400);
    }
    if (checks.validation && !checks.validation.ok) {
      error = excerpt(checks.validation.text || "The plan did not validate.", 400);
    }
    if (failed) error = `${failed.name}: ${excerpt(failed.text, 300)}`;
    if (
      checks.deploy &&
      !checks.deploy.ok &&
      isDuplicateNameFailure(checks.deploy.text)
    ) {
      error = en.errors.duplicateNames;
    }
  }

  if (state.timedOut) {
    status = "failed";
    error = "The run exceeded its time limit and was stopped.";
  }

  if (status === "failed" && !state.timedOut) {
    const limitText = [error, state.failure, summary].find(
      (text) => text && isUsageLimitError(text),
    );
    if (limitText) {
      error = `${en.errors.usageLimitNoFallback}: ${excerpt(limitText, 300)}`;
    }
  }

  if (plan) await savePlanFile(labId, plan).catch(() => undefined);

  await writeLab({
    ...lab,
    status,
    plan: plan ?? lab.plan,
    checks: { ...lab.checks, ...checks },
    artifacts,
    configurations,
    notes,
    summary,
    error,
    cancelRequested: false,
  });
  await emit(labId, { type: "lab.update" });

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

export function countNotes(
  prompt: string,
  plan: ReturnType<typeof extractPlan>,
): string[] {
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
  if (pcsPerLan) {
    const expected = Number(pcsPerLan[1]);
    const pcsByNetwork = new Map<string, number>();
    let canCompare = counts.pcs > 0;

    for (const device of plan.devices.filter((item) => item.category === "pc")) {
      const networks = new Set(
        Object.values(device.interfaces ?? {})
          .map(parseCidr)
          .filter((parsed) => parsed !== null)
          .map((parsed) => `${intToIpv4(parsed.network)}/${parsed.prefix}`),
      );
      if (networks.size !== 1) {
        canCompare = false;
        break;
      }
      const network = [...networks][0];
      pcsByNetwork.set(network, (pcsByNetwork.get(network) ?? 0) + 1);
    }

    if (
      canCompare &&
      [...pcsByNetwork.values()].some((count) => count !== expected)
    ) {
      notes.push(
        `Requested ${expected} PCs per LAN, plan has ${[...pcsByNetwork.values()].join(", ")} PCs per LAN.`,
      );
    }
  }

  const requestedSubnet = /\b(\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2})\b/.exec(prompt);
  if (requestedSubnet) {
    const used = new Set<string>();
    for (const device of plan.devices) {
      for (const value of Object.values(device.interfaces ?? {})) {
        const parsed = parseCidr(value);
        if (parsed) used.add(`${intToIpv4(parsed.network)}/${parsed.prefix}`);
      }
    }
    const wanted = parseCidr(requestedSubnet[1]);
    if (wanted) {
      const target = `${intToIpv4(wanted.network)}/${wanted.prefix}`;
      if (!used.has(target)) {
        notes.push(
          `Requested ${target}, plan uses ${[...used].join(", ") || "no IPv4 addresses"}.`,
        );
      }
    }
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

  const service = await getService();
  const router = new ModelFallbackRouter();
  const session = await createSessionTryingModels(
    {
      title: "PacketPilot status probe",
      directory: process.cwd(),
      agent: AGENT_ID,
    },
    router,
  );
  const promptText = buildStatusPrompt();
  let final: BridgeProbe;
  try {
    await sendPrompt(session.id, promptText).catch(async (error: unknown) => {
      if (!isUsageLimitError(error)) throw error;
      const switched = await switchToNextModel(session.id, router).catch(
        () => null,
      );
      if (!switched) throw error;
      await sendPrompt(session.id, promptText);
    });
    let deadline = Date.now() + 45_000;
    let result: BridgeProbe | undefined;
    let messages: Awaited<ReturnType<typeof listMessages>> = [];
    let handledThrough = 0;

    while (Date.now() < deadline) {
      messages = await listMessages(session.id);
      const tools = collectTools(messages);
      const bridge = findTool(tools, "pt_bridge_status");
      if (bridge?.status === "completed" || bridge?.status === "error") {
        result = {
          ok: bridge.status === "completed" && isBridgeConnected(bridge.text),
          text: bridge.text || "The bridge status tool returned no text.",
          checkedAt: Date.now(),
        };
        break;
      }
      const fresh = messages.slice(handledThrough);
      if (
        messageUsageLimit(fresh) ||
        isUsageLimitError(lastAssistantText(fresh))
      ) {
        handledThrough = messages.length;
        const switched = await switchToNextModel(session.id, router).catch(
          () => null,
        );
        if (switched) {
          await sendPrompt(session.id, promptText).catch(() => undefined);
          deadline = Date.now() + 45_000;
          continue;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    const assistantText = lastAssistantText(messages);
    final = result ?? {
      ok: false,
      text: isUsageLimitError(assistantText)
        ? en.errors.modelFallbackUnavailable
        : assistantText.startsWith(`${en.errors.openCodeExecutionPrefix}:`)
          ? excerpt(assistantText, 500)
          : assistantText
            ? `${en.errors.bridgeNoToolResult} ${en.errors.bridgeUnverifiedResponse} ${excerpt(assistantText, 500)}`
            : en.errors.bridgeNoStatus,
      checkedAt: Date.now(),
    };
  } finally {
    await service.client.session
      .remove({ sessionID: session.id })
      .catch(() => undefined);
  }

  probeCache.set("pt", { at: Date.now(), result: final });
  return final;
}
