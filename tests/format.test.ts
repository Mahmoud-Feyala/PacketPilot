import { describe, expect, it } from "vitest";
import {
  cleanTitle,
  dedupeConsecutiveLines,
  formatBytes,
  formatDate,
  formatDay,
  relativePath,
  relativeTime,
  shortInterface,
} from "../src/lib/lab/format";

describe("cleanTitle", () => {
  it("strips markdown and the Prompt: prefix from the real lab title", () => {
    expect(cleanTitle("**Prompt: Small Office Network Design**")).toBe(
      "Small Office Network Design",
    );
  });

  it("uses the first meaningful line and ignores leading blanks", () => {
    expect(cleanTitle("\n\n# Campus lab\n\nMore detail")).toBe("Campus lab");
  });

  it("trims long prompts on a word boundary with an ellipsis", () => {
    const title = cleanTitle(
      "A very long request about a university campus network with three buildings and OSPF",
    );
    expect(title.length).toBeLessThanOrEqual(41);
    expect(title.endsWith("…")).toBe(true);
    expect(title).not.toMatch(/\s…$/);
  });

  it("falls back for empty input", () => {
    expect(cleanTitle("   ")).toBe("Untitled lab");
  });
});

describe("relativePath", () => {
  it("keeps project-relative data paths", () => {
    expect(relativePath("data/artifacts/labs/lab_a549afc0/lab_a549afc0.pkt")).toBe(
      "data/artifacts/labs/lab_a549afc0/lab_a549afc0.pkt",
    );
  });

  it("converts Windows absolute paths", () => {
    expect(relativePath(String.raw`D:\Tech\JavaScript\PacketPilot\data\artifacts\lab_a549afc0.pkt`)).toBe(
      "data/artifacts/lab_a549afc0.pkt",
    );
  });

  it("never returns a drive letter or a home directory", () => {
    expect(relativePath(String.raw`C:\Users\kage404\secret.txt`)).toBe("secret.txt");
    expect(relativePath("/etc/passwd")).toBe("passwd");
  });
});

describe("formatBytes", () => {
  it("matches between the app and the report", () => {
    expect(formatBytes(0)).toBe("0 bytes");
    expect(formatBytes(69035)).toBe("67.4 KB");
    expect(formatBytes(10097)).toBe("9.9 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.0 MB");
  });
});

describe("formatDate", () => {
  it("uses ISO date and time in UTC", () => {
    expect(formatDate("2026-12-08T12:47:23.776Z")).toBe("2026-12-08 12:47 UTC");
    expect(formatDay("2026-12-08T12:47:23.776Z")).toBe("2026-12-08");
  });

  it("labels an invalid date instead of guessing", () => {
    expect(formatDate(Number.NaN)).toBe("unknown time");
  });
});

describe("relativeTime", () => {
  const now = Date.parse("2026-12-08T12:00:00.000Z");

  it("uses short buckets for a lab list", () => {
    expect(relativeTime(now - 5_000, now)).toBe("just now");
    expect(relativeTime(now - 12 * 60_000, now)).toBe("12 min ago");
    expect(relativeTime(now - 3 * 3_600_000, now)).toBe("3 h ago");
    expect(relativeTime(now - 4 * 86_400_000, now)).toBe("4 d ago");
  });

  it("falls back to a date after a month", () => {
    expect(relativeTime(now - 60 * 86_400_000, now)).toBe("2026-10-09");
  });
});

describe("shortInterface", () => {  it("shortens the common Cisco interface names", () => {
    expect(shortInterface("GigabitEthernet0/0")).toBe("Gi0/0");
    expect(shortInterface("FastEthernet0")).toBe("Fa0");
    expect(shortInterface("GigabitEthernet0/0/1")).toBe("Gi0/0/1");
    expect(shortInterface("Serial0/1/0")).toBe("Se0/1/0");
  });

  it("leaves unknown names untouched", () => {
    expect(shortInterface("Vlan10")).toBe("Vlan10");
    expect(shortInterface("")).toBe("");
  });
});

describe("dedupeConsecutiveLines", () => {
  it("collapses a heading pasted three times in a row", () => {
    const input = "Assignment 1\n\nAssignment 1\n\nAssignment 1\nObjective: two LANs";
    expect(dedupeConsecutiveLines(input)).toBe("Assignment 1\nObjective: two LANs");
  });

  it("keeps repeated lines that are not consecutive and normal prompts untouched", () => {
    expect(dedupeConsecutiveLines("run\n\nwalk\n\nrun")).toBe("run\n\nwalk\n\nrun");
    expect(dedupeConsecutiveLines("one router\ntwo switches")).toBe("one router\ntwo switches");
    expect(dedupeConsecutiveLines("")).toBe("");
  });
});
