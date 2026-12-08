import { describe, expect, it } from "vitest";
import { currentStage, runStages, type StageInput } from "../src/lib/lab/stages";

const check = (ok: boolean) => ({ ok, text: "", at: 0 });

const base: StageInput = {
  mode: "plan",
  status: "running",
  running: true,
  hasPlan: false,
  checks: {},
  events: [],
};

function states(input: StageInput) {
  return Object.fromEntries(runStages(input).map((stage) => [stage.id, stage.state]));
}

describe("runStages", () => {
  it("starts at connect and marks exactly one stage active", () => {
    const stages = runStages(base);
    expect(states(base)).toEqual({
      connect: "active",
      plan: "pending",
      validate: "pending",
      deploy: "skipped",
      verify: "skipped",
    });
    expect(stages.filter((stage) => stage.state === "active")).toHaveLength(1);
  });

  it("closes connect from a bridge tool result and activates plan", () => {
    const input: StageInput = {
      ...base,
      events: [{ type: "tool.ok", tool: "pt_bridge_status" }],
    };
    expect(states(input)).toMatchObject({ connect: "done", plan: "active" });
  });

  it("fails connect on a bridge error instead of advancing", () => {
    const input: StageInput = {
      ...base,
      events: [{ type: "tool.error", tool: "pt_bridge_status" }],
    };
    expect(states(input).connect).toBe("failed");
  });

  it("marks the full plan-only run and skips deploy/verify", () => {
    const input: StageInput = {
      ...base,
      running: false,
      status: "planned",
      hasPlan: true,
      checks: { bridge: check(true), validation: check(true) },
    };
    expect(states(input)).toEqual({
      connect: "done",
      plan: "done",
      validate: "done",
      deploy: "skipped",
      verify: "skipped",
    });
  });

  it("marks the full deployed run from saved checks", () => {
    const input: StageInput = {
      ...base,
      mode: "deploy",
      running: false,
      status: "deployed",
      hasPlan: true,
      checks: {
        bridge: check(true),
        validation: check(true),
        deploy: check(true),
        connectivity: check(true),
      },
    };
    expect(states(input)).toEqual({
      connect: "done",
      plan: "done",
      validate: "done",
      deploy: "done",
      verify: "done",
    });
  });

  it("does not claim verify after a failed deploy", () => {
    const input: StageInput = {
      ...base,
      mode: "deploy",
      running: false,
      status: "failed",
      hasPlan: true,
      checks: {
        bridge: check(true),
        validation: check(true),
        deploy: check(false),
      },
    };
    expect(states(input)).toMatchObject({
      deploy: "failed",
      verify: "pending",
    });
  });

  it("treats a failed validation as failed, not done", () => {
    const input: StageInput = {
      ...base,
      running: false,
      hasPlan: true,
      checks: { bridge: check(true), validation: check(false) },
    };
    expect(states(input).validate).toBe("failed");
  });

  it("prefers a later failure over an earlier tool success", () => {
    const input: StageInput = {
      ...base,
      events: [
        { type: "tool.ok", tool: "pt_plan_topology" },
        { type: "tool.error", tool: "pt_plan_topology" },
      ],
    };
    expect(states(input).plan).toBe("failed");
    expect(states(input).validate).toBe("pending");
    expect(currentStage(runStages(input))).toBe("plan");
  });

  it("lets a successful retry clear an earlier tool failure", () => {
    const input: StageInput = {
      ...base,
      mode: "deploy",
      events: [
        { type: "tool.error", tool: "packet-tracer_pt_validate_plan" },
        { type: "tool.ok", tool: "packet-tracer_pt_validate_plan" },
      ],
    };
    expect(states(input).validate).toBe("done");
  });

  it("ignores saved checks from a previous run while a new run is live", () => {
    const input: StageInput = {
      ...base,
      mode: "deploy",
      hasPlan: true,
      checks: {
        bridge: check(true),
        validation: check(true),
        deploy: check(true),
        connectivity: check(true),
      },
      events: [],
    };
    expect(states(input)).toMatchObject({
      connect: "active",
      plan: "pending",
      validate: "pending",
      deploy: "pending",
      verify: "pending",
    });
  });

  it("uses live tool results before the final checks are written", () => {
    const input: StageInput = {
      ...base,
      mode: "deploy",
      hasPlan: false,
      events: [
        { type: "tool.ok", tool: "pt_bridge_status" },
        { type: "tool.ok", tool: "pt_plan_topology" },
        { type: "tool.ok", tool: "pt_validate_plan" },
      ],
    };
    expect(states(input)).toMatchObject({
      connect: "done",
      plan: "done",
      validate: "done",
      deploy: "active",
    });
  });
});

describe("currentStage", () => {
  it("returns the active stage", () => {
    expect(currentStage(runStages(base))).toBe("connect");
  });

  it("falls back to a failed stage when the run stopped", () => {
    const input: StageInput = {
      ...base,
      running: false,
      events: [{ type: "tool.error", tool: "pt_bridge_status" }],
    };
    expect(currentStage(runStages(input))).toBe("connect");
  });

  it("returns null once every stage is resolved", () => {
    const input: StageInput = {
      ...base,
      running: false,
      hasPlan: true,
      checks: { bridge: check(true), validation: check(true) },
    };
    expect(currentStage(runStages(input))).toBeNull();
  });

  it("matches tools that carry their MCP server prefix", () => {
    // Real event streams name tools `packet-tracer_pt_*`, so an anchored match
    // left the stepper on "Plan" while validate and deploy had finished.
    const input: StageInput = {
      ...base,
      mode: "deploy",
      events: [
        { type: "tool.ok", tool: "packet-tracer_pt_bridge_status" },
        { type: "tool.ok", tool: "packet-tracer_pt_plan_topology" },
        { type: "tool.ok", tool: "packet-tracer_pt_validate_plan" },
        { type: "tool.ok", tool: "packet-tracer_pt_live_deploy" },
      ],
    };
    const stages = states(input);
    expect(stages).toMatchObject({
      connect: "done",
      plan: "done",
      validate: "done",
      deploy: "done",
      verify: "active",
    });
    expect(currentStage(runStages(input))).toBe("verify");
  });

  it("does not mistake a prefixed prefix-only tool for a stage tool", () => {
    const input: StageInput = {
      ...base,
      events: [{ type: "tool.ok", tool: "packet-tracer_pt_plan_topology_preview" }],
    };
    expect(states(input)).toMatchObject({ connect: "active", plan: "pending" });
  });
});
