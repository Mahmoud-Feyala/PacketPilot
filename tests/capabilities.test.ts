import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  blocked,
  capabilities,
  capability,
  unsupported,
  verified,
} from "../src/lib/capabilities";

const ROOT = path.join(__dirname, "..");

describe("capability matrix", () => {
  it("regenerates cleanly from the recorded evidence and allowlist", () => {
    expect(() =>
      execFileSync(process.execPath, ["scripts/capabilities/build.mjs"], {
        cwd: ROOT,
        stdio: "pipe",
      }),
    ).not.toThrow();
  });

  it("loads every generated entry with a valid status", () => {
    const statuses = new Set(["verified", "unsupported", "blocked_by_allowlist", "unknown"]);
    expect(capabilities().length).toBeGreaterThan(10);
    for (const entry of capabilities()) {
      expect(statuses.has(entry.status)).toBe(true);
      expect(entry.label.length).toBeGreaterThan(0);
    }
  });

  it("marks the requested denied tools as blocked, not unsupported", () => {
    const ids = ["printer", "wireless-clients", "vlan-trunk", "server-dhcp", "server-dns", "server-http"];
    for (const id of ids) expect(capability(id)?.status).toBe("blocked_by_allowlist");
  });

  it("gives every blocked entry a reason naming the denied tool", () => {
    for (const entry of blocked()) {
      expect(entry.reason, entry.id).toBeTruthy();
      expect(entry.reason, entry.id).toMatch(/pt_[a-z_]+/);
    }
  });

  it("lists no tool that is missing from the recorded MCP catalog", () => {
    const summary = JSON.parse(
      fs.readFileSync(path.join(ROOT, "docs/evidence/tools-summary.json"), "utf8"),
    );
    const catalog = new Set(
      (Array.isArray(summary) ? summary : Object.values(summary))
        .map((tool) => (tool as { name?: string })?.name)
        .filter(Boolean),
    );
    for (const entry of capabilities()) {
      for (const tool of entry.tools ?? []) {
        expect(catalog.has(tool), `${entry.id} -> ${tool}`).toBe(true);
      }
    }
  });

  it("never claims a verified capability whose tool is not allowlisted", () => {
    const opencode = fs.readFileSync(path.join(ROOT, "opencode.json"), "utf8");
    const allowed = new Set(
      [...opencode.matchAll(/"packet-tracer_(pt_[a-z_]+)"/g)]
        .filter((match) => opencode.slice(match.index, match.index + 260).includes('"allow"'))
        .map((match) => match[1]),
    );
    for (const entry of verified()) {
      for (const tool of entry.tools ?? []) {
        expect(allowed.has(tool), `${entry.id} -> ${tool}`).toBe(true);
      }
    }
  });

  it("keeps unsupported entries honest (a reason, no success claim)", () => {
    for (const entry of unsupported()) {
      expect(entry.reason, entry.id).toBeTruthy();
      expect(entry.status).not.toBe("verified");
    }
  });
});
