import { describe, expect, it } from "vitest";
import { lineDiff } from "../src/lib/workspace/diff";

describe("lineDiff", () => {
  it("reports identical texts without changes", () => {
    const result = lineDiff("a\nb\nc", "a\nb\nc");
    expect(result.identical).toBe(true);
    expect(result.added).toBe(0);
    expect(result.removed).toBe(0);
    expect(result.rows).toHaveLength(3);
  });

  it("counts an added line and keeps the common lines", () => {
    const result = lineDiff("a\nb", "a\nb\nc");
    expect(result.added).toBe(1);
    expect(result.removed).toBe(0);
    expect(result.rows.map((row) => row.kind)).toEqual(["same", "same", "add"]);
    expect(result.rows[2]).toMatchObject({ text: "c", afterLine: 3 });
  });

  it("counts a removed line", () => {
    const result = lineDiff("a\nb\nc", "a\nc");
    expect(result.removed).toBe(1);
    expect(result.added).toBe(0);
    expect(result.rows[1]).toMatchObject({ kind: "remove", text: "b", beforeLine: 2 });
  });

  it("marks a changed line as one removal plus one addition", () => {
    const result = lineDiff("hostname R1", "hostname R2");
    expect(result.identical).toBe(false);
    expect(result.removed).toBe(1);
    expect(result.added).toBe(1);
  });

  it("normalises CRLF so the same text is not reported as different", () => {
    expect(lineDiff("a\r\nb", "a\nb").identical).toBe(true);
  });
});
