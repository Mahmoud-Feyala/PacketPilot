/**
 * Derive the run stages from what actually happened.
 *
 * A stage is only `done` when the matching tool succeeded or the saved check
 * passed. Nothing here guesses progress from the clock or from the agent's
 * prose, so the stepper can never show "Deploy ✓" for a plan-only run.
 */

import type { Lab, RunMode, UiEvent } from "./schema";

export const STAGE_IDS = [
  "connect",
  "plan",
  "validate",
  "deploy",
  "verify",
] as const;

export type StageId = (typeof STAGE_IDS)[number];
export type StageState = "done" | "active" | "failed" | "pending" | "skipped";

export type RunStage = {
  id: StageId;
  state: StageState;
};

type ToolResult = { ok: boolean };

export type StageInput = {
  mode: RunMode;
  status: string;
  running?: boolean;
  hasPlan: boolean;
  checks?: Lab["checks"];
  events?: ReadonlyArray<Pick<UiEvent, "type" | "tool">>;
};

/**
 * Tool names arrive prefixed with their MCP server (`packet-tracer_pt_deploy`),
 * so stages match on the suffix. An anchored `/^pt_/` test silently failed on
 * every real run, which left the stepper stuck on "Plan" while validate and
 * deploy had already finished.
 */
const STAGE_TOOLS: Record<StageId, string[]> = {
  connect: ["pt_bridge_status"],
  plan: ["pt_plan_topology", "pt_full_build"],
  validate: ["pt_validate_plan"],
  deploy: ["pt_live_deploy"],
  verify: ["pt_verify_connectivity", "pt_health_check"],
};

function matchesStage(id: StageId, tool: string): boolean {
  return STAGE_TOOLS[id].some((suffix) => tool === suffix || tool.endsWith(`_${suffix}`));
}

function toolResults(events: StageInput["events"]): Map<StageId, ToolResult[]> {
  const results = new Map<StageId, ToolResult[]>();
  for (const event of events ?? []) {
    if (event.type !== "tool.ok" && event.type !== "tool.error") continue;
    for (const id of STAGE_IDS) {
      if (!event.tool || !matchesStage(id, event.tool)) continue;
      const list = results.get(id) ?? [];
      list.push({ ok: event.type === "tool.ok" });
      results.set(id, list);
    }
  }
  return results;
}

/** The latest result wins, so a successful retry clears an earlier failure. */
function toolState(results: ToolResult[] | undefined): StageState | null {
  if (!results || results.length === 0) return null;
  return results[results.length - 1].ok ? "done" : "failed";
}

function checkState(check: { ok: boolean } | undefined): StageState | null {
  if (!check) return null;
  return check.ok ? "done" : "failed";
}

/**
 * While a run is live, only its own tool events describe progress; saved
 * checks still belong to the previous completed run. Once the run stops, the
 * saved checks are the proof and live events are the fallback for anything
 * the finalise pass did not record.
 */
export function runStages(input: StageInput): RunStage[] {
  const tools = toolResults(input.events);
  const resolve = (check: StageState | null, id: StageId): StageState => {
    const live = toolState(tools.get(id));
    if (input.running) return live ?? "pending";
    return check ?? live ?? "pending";
  };
  const status: Record<StageId, StageState> = {
    connect: resolve(checkState(input.checks?.bridge), "connect"),
    plan: "pending",
    validate: resolve(checkState(input.checks?.validation), "validate"),
    deploy: "pending",
    verify: "pending",
  };

  // A tool result from this run beats a plan left over from a previous one.
  status.plan = input.running
    ? (toolState(tools.get("plan")) ?? "pending")
    : (toolState(tools.get("plan")) ?? (input.hasPlan ? "done" : "pending"));

  if (input.mode === "plan") {
    status.deploy = "skipped";
    status.verify = "skipped";
  } else {
    status.deploy = resolve(checkState(input.checks?.deploy), "deploy");

    const connectivity = checkState(input.checks?.connectivity);
    const health = checkState(input.checks?.health);
    const verifyCheck =
      connectivity === "failed" || health === "failed"
        ? "failed"
        : connectivity === "done" || health === "done"
          ? "done"
          : null;
    status.verify = input.running
      ? (toolState(tools.get("verify")) ?? "pending")
      : (verifyCheck ?? toolState(tools.get("verify")) ?? "pending");
  }

  const stages: RunStage[] = STAGE_IDS.map((id) => ({ id, state: status[id] }));

  // Exactly one stage is active: the first one that has not resolved. A failed
  // stage halts the run, so nothing after it is presented as in progress.
  if (input.running && !stages.some((stage) => stage.state === "failed")) {
    const first = stages.find((stage) => stage.state === "pending");
    if (first) first.state = "active";
  }

  return stages;
}

/** The stage the UI should describe while a run is in progress. */
export function currentStage(stages: RunStage[]): StageId | null {
  return (
    stages.find((stage) => stage.state === "active")?.id ??
    stages.find((stage) => stage.state === "failed")?.id ??
    null
  );
}


