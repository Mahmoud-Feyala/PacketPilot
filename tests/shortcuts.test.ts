import { describe, expect, it } from "vitest";
import { shortcutFor, tabForKey } from "../src/lib/workspace/shortcuts";

describe("keyboard shortcuts", () => {
  it("maps 1–5 to the five tabs", () => {
    expect(tabForKey("1")).toBe("overview");
    expect(tabForKey("5")).toBe("report");
    expect(tabForKey("6")).toBeNull();
    expect(tabForKey("a")).toBeNull();
  });

  it("opens the run log with L", () => {
    expect(shortcutFor({ key: "l" }, { tagName: "BODY" })).toEqual({ type: "log" });
    expect(shortcutFor({ key: "L" }, { tagName: "BODY" })).toEqual({ type: "log" });
  });

  it("never steals keys while typing in a field", () => {
    expect(shortcutFor({ key: "2" }, { tagName: "INPUT" })).toBeNull();
    expect(shortcutFor({ key: "l" }, { tagName: "TEXTAREA" })).toBeNull();
    expect(shortcutFor({ key: "3" }, { tagName: "DIV", isContentEditable: true })).toBeNull();
  });

  it("opens the command palette from a field too", () => {
    expect(shortcutFor({ key: "k", ctrlKey: true }, { tagName: "TEXTAREA" })).toEqual({
      type: "palette",
    });
    expect(shortcutFor({ key: "k", metaKey: true }, { tagName: "INPUT" })).toEqual({
      type: "palette",
    });
  });

  it("ignores modified keys other than the palette chord", () => {
    expect(shortcutFor({ key: "2", ctrlKey: true }, { tagName: "BODY" })).toBeNull();
    expect(shortcutFor({ key: "l", altKey: true }, { tagName: "BODY" })).toBeNull();
  });
});
