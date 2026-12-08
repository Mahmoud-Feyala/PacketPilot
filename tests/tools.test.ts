import { describe, expect, it } from "vitest";
import type { UiEvent } from "../src/lib/lab/schema";
import { latestRunCalls, latestRunEvents, toolCalls, toolDisplayName } from "../src/lib/workspace/tools";

const at = (seq: number, type: UiEvent["type"], rest: Partial<UiEvent> = {}): UiEvent => ({
  seq,
  at: 1_000 + seq,
  type,
  ...rest,
});

describe("toolDisplayName", () => {
  it("drops the MCP server prefix but keeps the pt_ tool name", () => {
    expect(toolDisplayName("packet-tracer_pt_live_deploy")).toBe("pt_live_deploy");
    expect(toolDisplayName("pt_cli")).toBe("pt_cli");
    expect(toolDisplayName("some_other_tool")).toBe("some_other_tool");
  });
});

describe("toolCalls", () => {
  it("folds start, input, output and success into one card", () => {
    const events: UiEvent[] = [
      at(1, "tool.start", { tool: "pt_plan_topology", detail: "c1" }),
      at(2, "tool.input", { tool: "pt_plan_topology", detail: "c1", text: '{"prompt":"x"}' }),
      at(3, "tool.ok", { tool: "pt_plan_topology", detail: "c1", text: "11 devices" }),
    ];
    expect(toolCalls(events)).toEqual([
      {
        id: "c1",
        name: "pt_plan_topology",
        status: "ok",
        at: 1_001,
        input: '{"prompt":"x"}',
        text: "11 devices",
      },
    ]);
  });

  it("marks a failed call as error and keeps the message", () => {
    const events: UiEvent[] = [
      at(1, "tool.start", { tool: "pt_live_deploy", detail: "c2" }),
      at(2, "tool.error", { tool: "pt_live_deploy", detail: "c2", text: "denied" }),
    ];
    expect(toolCalls(events)[0]).toMatchObject({ status: "error", text: "denied" });
  });

  it("leaves a call running until a terminal event arrives", () => {
    const events: UiEvent[] = [at(1, "tool.start", { tool: "pt_cli", detail: "c3" })];
    expect(toolCalls(events)[0].status).toBe("running");
  });

  it("falls back to a per-event id when the call id is missing", () => {
    const events: UiEvent[] = [at(1, "tool.start", { tool: "pt_bridge_status" })];
    expect(toolCalls(events)[0].id).toBe("pt_bridge_status-1");
  });

  it("keeps independent calls apart", () => {
    const events: UiEvent[] = [
      at(1, "tool.start", { tool: "a", detail: "c1" }),
      at(2, "tool.start", { tool: "b", detail: "c2" }),
      at(3, "tool.ok", { tool: "a", detail: "c1" }),
    ];
    expect(toolCalls(events).map((call) => [call.name, call.status])).toEqual([
      ["a", "ok"],
      ["b", "running"],
    ]);
  });
});

describe("latestRunEvents", () => {
  it("returns only the current run so stale tool results cannot drive the stepper", () => {
    const events: UiEvent[] = [
      at(1, "tool.ok", { tool: "packet-tracer_pt_live_deploy" }),
      at(2, "run.start"),
      at(3, "tool.start", { tool: "packet-tracer_pt_bridge_status" }),
    ];
    expect(latestRunEvents(events).map((event) => event.seq)).toEqual([2, 3]);
  });
});

describe("latestRunCalls", () => {
  it("drops calls from earlier runs", () => {
    const events: UiEvent[] = [
      at(1, "tool.start", { tool: "old", detail: "c1" }),
      at(2, "tool.ok", { tool: "old", detail: "c1" }),
      at(3, "run.start"),
      at(4, "tool.start", { tool: "new", detail: "c2" }),
      at(5, "tool.ok", { tool: "new", detail: "c2" }),
    ];
    expect(latestRunCalls(events).map((call) => call.name)).toEqual(["new"]);
  });

  it("uses every call when no run has started yet", () => {
    const events: UiEvent[] = [at(1, "tool.start", { tool: "one", detail: "c1" })];
    expect(latestRunCalls(events)).toHaveLength(1);
  });
});
