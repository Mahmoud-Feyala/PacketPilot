import { describe, expect, it } from "vitest";
import {
  DEFAULT_TAB,
  TABS,
  isTab,
  labHref,
  legacyChatHref,
  parseLabPath,
} from "../src/lib/workspace/routes";

describe("isTab", () => {
  it("accepts every defined tab", () => {
    for (const tab of TABS) expect(isTab(tab)).toBe(true);
  });

  it("rejects unknown and empty values", () => {
    expect(isTab("activity")).toBe(false);
    expect(isTab("Overview")).toBe(false);
    expect(isTab(null)).toBe(false);
    expect(isTab("")).toBe(false);
  });
});

describe("labHref", () => {
  it("builds the canonical tab URL", () => {
    expect(labHref("lab_a549afc0", "tests")).toBe("/app/labs/lab_a549afc0/tests");
  });

  it("defaults to overview", () => {
    expect(labHref("lab_a549afc0")).toBe("/app/labs/lab_a549afc0/overview");
    expect(DEFAULT_TAB).toBe("overview");
  });

  it("encodes ids that need it", () => {
    expect(labHref("lab x", "report")).toBe("/app/labs/lab%20x/report");
  });
});

describe("parseLabPath", () => {
  it("reads a lab and its tab", () => {
    expect(parseLabPath("/app/labs/lab_a549afc0/configuration")).toEqual({
      id: "lab_a549afc0",
      tab: "configuration",
    });
  });

  it("treats a bare lab path as the default tab", () => {
    expect(parseLabPath("/app/labs/lab_a549afc0")).toEqual({
      id: "lab_a549afc0",
      tab: null,
    });
  });

  it("reports an unknown tab as null so the page can redirect", () => {
    expect(parseLabPath("/app/labs/lab_a549afc0/chat")).toEqual({
      id: "lab_a549afc0",
      tab: null,
    });
  });

  it("handles a trailing slash", () => {
    expect(parseLabPath("/app/labs/lab_a549afc0/topology/")?.tab).toBe("topology");
  });

  it("ignores paths that are not lab routes", () => {
    expect(parseLabPath("/app")).toBeNull();
    expect(parseLabPath("/app/settings")).toBeNull();
    expect(parseLabPath("/app/labs")).toBeNull();
    expect(parseLabPath("/app/chat/lab_a549afc0")).toBeNull();
  });
});

describe("legacyChatHref", () => {
  it("maps an old chat link to overview", () => {
    expect(legacyChatHref("/app/chat/lab_a549afc0")).toBe(
      "/app/labs/lab_a549afc0/overview",
    );
  });

  it("ignores anything else", () => {
    expect(legacyChatHref("/app/labs/lab_a549afc0/overview")).toBeNull();
    expect(legacyChatHref("/app")).toBeNull();
  });
});
