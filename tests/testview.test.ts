import { describe, expect, it } from "vitest";
import type { PingRow } from "../src/lib/lab/requirements";
import {
  buildTestGraph,
  edgePath,
  formatValidationRaw,
  parsePingDetail,
  parseValidation,
  splitTarget,
} from "../src/lib/workspace/testview";

function ping(overrides: Partial<PingRow>): PingRow {
  return {
    from: "PC1",
    target: "PC5 (192.168.1.2)",
    expected: "Reply",
    result: "Passed",
    detail: "3 of 4 replies, 25% loss",
    ...overrides,
  };
}

describe("parsePingDetail", () => {
  it("reads sent, received and loss from the recorded detail", () => {
    expect(parsePingDetail("3 of 4 replies, 25% loss")).toEqual({
      sent: 4,
      received: 3,
      lossPct: 25,
    });
    expect(parsePingDetail("5 of 5 replies")).toEqual({ sent: 5, received: 5, lossPct: 0 });
  });

  it("returns null when the detail carries no counts", () => {
    expect(parsePingDetail("No recorded ping result for this check.")).toBeNull();
    expect(parsePingDetail("")).toBeNull();
  });
});

describe("splitTarget", () => {
  it("separates device name from its address", () => {
    expect(splitTarget("PC5 (192.168.1.2)")).toEqual({ device: "PC5", address: "192.168.1.2" });
    expect(splitTarget("192.168.1.2")).toEqual({ device: "192.168.1.2", address: null });
  });
});

describe("parseValidation", () => {
  it("turns the tool's raw JSON into counts and a summary", () => {
    const text = JSON.stringify({
      valid: true,
      error_count: 0,
      warning_count: 0,
      errors: [],
      warnings: [],
      summary: "✅ Valid plan. No errors found.",
    });
    const parsed = parseValidation(text);
    expect(parsed.isJson).toBe(true);
    expect(parsed.valid).toBe(true);
    expect(parsed.errorCount).toBe(0);
    expect(parsed.warningCount).toBe(0);
    expect(parsed.summary).toContain("Valid plan");
  });

  it("keeps error and warning entries readable, objects included", () => {
    const text = JSON.stringify({
      valid: false,
      errors: ["duplicate address 192.168.0.1", { message: "unknown device R9" }],
      warnings: [{ code: "slow-link" }],
      summary: "2 problems",
    });
    const parsed = parseValidation(text);
    expect(parsed.valid).toBe(false);
    expect(parsed.errorCount).toBe(2);
    expect(parsed.errors).toEqual(["duplicate address 192.168.0.1", "unknown device R9"]);
    expect(parsed.warnings).toEqual(["slow-link"]);
  });

  it("falls back to plain text for non-JSON output", () => {
    const parsed = parseValidation("Plan validation: passed.");
    expect(parsed.isJson).toBe(false);
    expect(parsed.valid).toBeNull();
  });

  it("pretty-prints JSON for the raw view and leaves text untouched", () => {
    expect(formatValidationRaw('{"valid":true}')).toBe('{\n  "valid": true\n}');
    expect(formatValidationRaw("plain text")).toBe("plain text");
  });
});

describe("buildTestGraph", () => {
  it("collects unique devices with their addresses", () => {
    const graph = buildTestGraph([
      ping({}),
      ping({ from: "PC5", target: "PC1 (192.168.0.2)", detail: "4 of 4 replies" }),
    ]);
    expect(graph.nodes.map((node) => node.name)).toEqual(["PC1", "PC5"]);
    expect(graph.nodes[0].address).toBe("192.168.0.2");
    expect(graph.nodes[1].address).toBe("192.168.1.2");
    expect(graph.edges).toHaveLength(2);
  });

  it("curves reverse-direction pings apart instead of overlapping them", () => {
    const graph = buildTestGraph([
      ping({}),
      ping({ from: "PC5", target: "PC1 (192.168.0.2)" }),
    ]);
    expect(graph.edges[0].curve).not.toBe(graph.edges[1].curve);
    expect(edgePath(graph.edges[0], graph.nodes)).toMatch(/^M \d+ \d+ Q/);
    expect(edgePath(graph.edges[1], graph.nodes)).toMatch(/^M \d+ \d+ Q/);
  });

  it("draws a self-ping as a loop above the node", () => {
    const graph = buildTestGraph([ping({ target: "PC1" })]);
    expect(graph.edges[0].selfLoop).toBe(true);
    expect(edgePath(graph.edges[0], graph.nodes)).toContain(" C ");
  });

  it("handles the empty case without nodes or edges", () => {
    const graph = buildTestGraph([]);
    expect(graph.nodes).toEqual([]);
    expect(graph.edges).toEqual([]);
  });
});
