import { describe, expect, it } from "vitest";
import {
  cleanTitle,
  formatBytes,
  formatDate,
  formatDay,
  relativePath,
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

describe("shortInterface", () => {
  it("shortens the common Cisco interface names", () => {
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
