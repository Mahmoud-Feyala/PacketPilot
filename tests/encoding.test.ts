import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.join(__dirname, "..");
const SCAN_ROOTS = ["src", "scripts", "data/demo"];
const EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".json", ".md", ".css", ".html"]);
const BROKEN = ["Ã", "Â", "â€"];
const SKIP = new Set(["node_modules", ".next", ".git", "screenshots"]);

function walk(directory: string, files: string[] = []): string[] {
  if (!fs.existsSync(directory)) return files;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (EXTENSIONS.has(path.extname(entry.name))) files.push(full);
  }
  return files;
}

describe("UTF-8 hygiene", () => {
  it("has no mojibake in source, scripts or demo data", () => {
    const offenders: string[] = [];
    for (const root of SCAN_ROOTS) {
      for (const file of walk(path.join(ROOT, root))) {
        const text = fs.readFileSync(file, "utf8");
        for (const marker of BROKEN) {
          if (text.includes(marker)) {
            offenders.push(`${path.relative(ROOT, file)} contains ${marker}`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("does not use text glyphs as close buttons", () => {
    const offenders: string[] = [];
    for (const file of walk(path.join(ROOT, "src"))) {
      if (!file.endsWith(".tsx")) continue;
      const text = fs.readFileSync(file, "utf8");
      if (/>\s*[×✕✖]\s*</.test(text)) offenders.push(path.relative(ROOT, file));
    }
    expect(offenders).toEqual([]);
  });
});
