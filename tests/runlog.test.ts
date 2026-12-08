import { describe, expect, it } from "vitest";
import type { UiEvent } from "../src/lib/lab/schema";
import { eventSeverity, problemRows, runLogRows, runLogText } from "../src/lib/workspace/runlog";

function event(seq: number, type: UiEvent["type"], extra: Partial<UiEvent> = {}): UiEvent {
  return { seq, at: 1_700_000_000_000 + seq * 1000, type, ...extra };
}

describe("run log", () => {
  it("derives severity from the event type, not the message text", () => {
    expect(eventSeverity(event(1, "tool.ok", { text: "% Invalid input detected" }))).toBe("ok");
    expect(eventSeverity(event(2, "tool.error"))).toBe("err");
    expect(eventSeverity(event(3, "run.cancelled"))).toBe("warn");
    expect(eventSeverity(event(4, "text", { text: "error" }))).toBe("info");
  });

  it("sorts rows by sequence and keeps the tool name", () => {
    const rows = runLogRows([
      event(3, "tool.ok", { tool: "pt_add_link", detail: "call-3" }),
      event(1, "run.start"),
      event(2, "tool.start", { tool: "pt_bridge_status" }),
    ]);
    expect(rows.map((row) => row.seq)).toEqual([1, 2, 3]);
    expect(rows[2]).toMatchObject({ tool: "pt_add_link", severity: "ok" });
  });

  it("filters to problems only", () => {
    const rows = runLogRows([
      event(1, "run.start"),
      event(2, "tool.ok", { tool: "pt_plan_topology" }),
      event(3, "tool.error", { tool: "pt_add_device" }),
    ]);
    expect(problemRows(rows).map((row) => row.seq)).toEqual([3]);
  });

  it("renders a copyable text block with time and severity", () => {
    const text = runLogText(runLogRows([event(7, "tool.error", { tool: "pt_add_device" })]));
    expect(text).toContain("007");
    expect(text).toContain("err");
    expect(text).toContain("pt_add_device");
  });
});
