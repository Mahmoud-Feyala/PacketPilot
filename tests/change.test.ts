import { describe, expect, it } from "vitest";
import {
  CHANGES_HEADING,
  appendRequestChange,
  splitRequest,
} from "../src/lib/workspace/change";

const PROMPT =
  "**Prompt: Small Office Network Design**\n\nOne router, two switches and four PCs.";

describe("splitRequest", () => {
  it("returns the whole prompt when no change was requested", () => {
    expect(splitRequest(PROMPT)).toEqual({
      original: "**Prompt: Small Office Network Design**\n\nOne router, two switches and four PCs.",
      changes: [],
    });
  });

  it("splits the original from the appended changes", () => {
    const prompt = `${PROMPT}\n\n${CHANGES_HEADING}\n- no printer\n- add a guest VLAN`;
    expect(splitRequest(prompt)).toEqual({
      original: "**Prompt: Small Office Network Design**\n\nOne router, two switches and four PCs.",
      changes: ["no printer", "add a guest VLAN"],
    });
  });

  it("handles a prompt that starts with the heading", () => {
    expect(splitRequest(`${CHANGES_HEADING}\n- one thing`)).toEqual({
      original: "",
      changes: ["one thing"],
    });
  });
});

describe("appendRequestChange", () => {
  it("adds the heading once and keeps the original first", () => {
    const next = appendRequestChange(PROMPT, "  add a guest VLAN  ");
    expect(next).toContain(PROMPT);
    expect(next.indexOf(CHANGES_HEADING)).toBeGreaterThan(next.indexOf("four PCs"));
    expect(splitRequest(next).changes).toEqual(["add a guest VLAN"]);
  });

  it("appends to an existing change list", () => {
    const once = appendRequestChange(PROMPT, "no printer");
    const twice = appendRequestChange(once, "use OSPF");
    expect(twice.match(/## Requested changes/g)).toHaveLength(1);
    expect(splitRequest(twice).changes).toEqual(["no printer", "use OSPF"]);
  });

  it("ignores an empty or duplicate instruction", () => {
    const once = appendRequestChange(PROMPT, "no printer");
    expect(appendRequestChange(once, "   ")).toBe(once);
    expect(appendRequestChange(once, "no printer")).toBe(once);
  });

  it("collapses whitespace in the new line", () => {
    expect(appendRequestChange(PROMPT, "add\n\ttwo   PCs").endsWith("- add two PCs")).toBe(true);
  });
});
