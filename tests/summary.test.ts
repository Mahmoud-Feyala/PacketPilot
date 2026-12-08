import { describe, expect, it } from "vitest";
import { parseRunSummary, runMetrics } from "../src/lib/workspace/summary";

const realRun = `**Lab lab_a549afc0 — deployed and verified.**

- Bridge: "CONNECTED over both channels"
- Deploy: "Commands sent: 31 / Devices: 11/11 verified / Links: 10/10 verified"
- Ping PC1 → 192.168.0.4: \`Packets: Sent = 4, Received = 4, Lost = 0 (0% loss)\`

Two things you should know:

1. **The printer is not in the lab.** The planner has no printer argument.
2. **The laptops are wired, not Wi-Fi.** No module-install tool exists.
3. Saving had to fall back: the directory does not exist.`;

describe("parseRunSummary", () => {
  it("takes the first line as the headline without the markdown", () => {
    expect(parseRunSummary(realRun).headline).toBe("Lab lab_a549afc0 — deployed and verified.");
  });

  it("turns bullets into label/value details and drops the quotes", () => {
    const { details } = parseRunSummary(realRun);
    expect(details).toHaveLength(3);
    expect(details[0]).toEqual({
      label: "Bridge",
      value: "CONNECTED over both channels",
    });
    expect(details[1].value).toBe(
      "Commands sent: 31 / Devices: 11/11 verified / Links: 10/10 verified",
    );
  });

  it("collects numbered notes and keeps their inner details", () => {
    const { notes } = parseRunSummary(realRun);
    expect(notes).toHaveLength(3);
    expect(notes[0]).toEqual({
      lead: "The printer is not in the lab",
      text: "The planner has no printer argument.",
    });
    expect(notes[2].text).toContain("Saving had to fall back");
  });

  it("uses a short line ending in a colon as the notes caption", () => {
    expect(parseRunSummary(realRun).caption).toBe("Two things you should know");
  });

  it("appends wrapped prose to the note above it", () => {
    const text = "Lab ready.\n\n1. First point.\n   and it continues here.\n2. Second point.";
    expect(parseRunSummary(text).notes).toEqual([
      { lead: "", text: "First point. and it continues here." },
      { lead: "", text: "Second point." },
    ]);
  });

  it("returns an empty shape without a summary", () => {
    expect(parseRunSummary("")).toEqual({
      headline: "",
      details: [],
      notes: [],
      caption: null,
    });
    expect(parseRunSummary(null).details).toEqual([]);
  });

  it("keeps a detail that runs over a line without a label", () => {
    const text = "Done.\n- one line\nA sentence with no colon.";
    expect(parseRunSummary(text).details).toEqual([
      { label: "", value: "one line" },
      { label: "", value: "A sentence with no colon." },
    ]);
  });
});

describe("runMetrics", () => {
  const labels = {
    devices: "Devices",
    links: "Links",
    configurations: "Configs",
    pings: "Pings",
    checks: "Checks",
  };

  it("counts passed pings and passed checks", () => {
    const metrics = runMetrics({
      devices: 11,
      links: 10,
      configurations: 3,
      pings: [
        { result: "Passed" },
        { result: "Failed" },
        { result: "Passed" },
      ],
      checks: 5,
      checksPassed: 4,
      labels,
    });
    expect(metrics.map((metric) => metric.value)).toEqual(["11", "10", "2/3", "3", "4/5"]);
  });

  it("shows a dash when no ping was requested", () => {
    const metrics = runMetrics({
      devices: 0,
      links: 0,
      configurations: 0,
      pings: [],
      checks: 0,
      checksPassed: 0,
      labels,
    });
    expect(metrics.find((metric) => metric.id === "pings")?.value).toBe("—");
  });
});
