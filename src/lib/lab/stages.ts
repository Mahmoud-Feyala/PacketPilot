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

const STAGE_TOOLS: Record<StageId, RegExp> = {
  connect: /^pt_bridge_status$/,
  plan: /^pt_(plan_topology|full_build)$/,
  validate: /^pt_validate_plan$/,
  deploy: /^pt_live_deploy$/,
  verify: /^pt_(verify_connectivity|health_check)$/,
};

function toolResults(events: StageInput["events"]): Map<StageId, ToolResult[]> {
  const results = new Map<StageId, ToolResult[]>();
  for (const event of events ?? []) {
    if (event.type !== "tool.ok" && event.type !== "tool.error") continue;
    for (const id of STAGE_IDS) {
      if (!event.tool || !STAGE_TOOLS[id].test(event.tool)) continue;
      const list = results.get(id) ?? [];
      list.push({ ok: event.type === "tool.ok" });
      results.set(id, list);
    }
  }
  return results;
}

/** A failed tool result wins over an earlier success. */
function toolState(results: ToolResult[] | undefined): StageState | null {
  if (!results || results.length === 0) return null;
  return results.some((result) => !result.ok) ? "failed" : "done";
}

function checkState(check: { ok: boolean } | undefined): StageState | null {
  if (!check) return null;
  return check.ok ? "done" : "failed";
}

/**
 * The saved checks describe the last completed run; live tool events describe
 * the current one. Checks come first because they are proof, events fall back
 * while the finalize pass has not written the checks yet.
 */
export function runStages(input: StageInput): RunStage[] {
  const tools = toolResults(input.events);
  const status: Record<StageId, StageState> = {
    connect: checkState(input.checks?.bridge) ?? toolState(tools.get("connect")) ?? "pending",
    plan: "pending",
    validate: checkState(input.checks?.validation) ?? toolState(tools.get("validate")) ?? "pending",
    deploy: "pending",
    verify: "pending",
  };

  status.plan = input.hasPlan ? "done" : (toolState(tools.get("plan")) ?? "pending");

  if (input.mode === "plan") {
    status.deploy = "skipped";
    status.verify = "skipped";
  } else {
    status.deploy =
      checkState(input.checks?.deploy) ?? toolState(tools.get("deploy")) ?? "pending";

    const connectivity = checkState(input.checks?.connectivity);
    const health = checkState(input.checks?.health);
    const verifyCheck =
      connectivity === "failed" || health === "failed"
        ? "failed"
        : connectivity === "done" || health === "done"
          ? "done"
          : null;
    status.verify = verifyCheck ?? toolState(tools.get("verify")) ?? "pending";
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


