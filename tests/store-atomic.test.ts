import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { writeFileAtomic } from "../src/lib/lab/store";

describe("writeFileAtomic", () => {
  it("writes, overwrites, creates parent dirs, and leaves no temp files", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "packetpilot-test-"));
    try {
      const target = path.join(dir, "nested", "lab.json");
      await writeFileAtomic(target, "{\"v\":1}");
      expect(await fs.readFile(target, "utf8")).toBe("{\"v\":1}");

      await writeFileAtomic(target, "{\"v\":2}");
      expect(await fs.readFile(target, "utf8")).toBe("{\"v\":2}");

      const entries = await fs.readdir(path.dirname(target));
      expect(entries.filter((entry) => entry.includes(".tmp-"))).toEqual([]);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
