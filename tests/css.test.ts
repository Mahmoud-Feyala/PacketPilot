import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The stylesheet split is a contract, not a suggestion:
 *   - workspace.css owns the lab shell, globals.css the public/auth surfaces,
 *     landing-polish.css the landing page, settings.css the settings route.
 *   - A selector defined in one of them may not be redefined in another,
 *     because the later file would silently win.
 *   - The old chat workspace is gone, so its components, its stylesheet and
 *     its class prefixes must not come back.
 */

const ROOT = join(__dirname, "..");
const APP = join(ROOT, "src", "app");

const WORKSPACE = readFileSync(join(APP, "workspace.css"), "utf8");
const GLOBALS = readFileSync(join(APP, "globals.css"), "utf8");
const LANDING = readFileSync(join(APP, "landing-polish.css"), "utf8");
const SETTINGS = readFileSync(join(APP, "settings.css"), "utf8");

/** Keyframe steps (`from`, `to`, `50%`) are not element selectors. */
function stripKeyframes(css: string): string {
  return css.replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
}

/** Every selector prelude in a stylesheet, normalised, at any nesting depth. */
function selectors(css: string): string[] {
  const text = stripKeyframes(css.replace(/\/\*[\s\S]*?\*\//g, ""));
  const found: string[] = [];
  let depth = 0;
  let buffer = "";
  let inString: string | null = null;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (char === inString && text[i - 1] !== "\\") inString = null;
      buffer += char;
      continue;
    }
    if (char === '"' || char === "'") {
      inString = char;
      buffer += char;
      continue;
    }
    if (char === "{") {
      const prelude = buffer.trim();
      if (prelude && !prelude.startsWith("@")) {
        for (const part of prelude.split(",")) {
          const selector = part.replace(/\s+/g, " ").trim();
          if (selector) found.push(selector);
        }
      }
      depth += 1;
      buffer = "";
      continue;
    }
    if (char === "}") {
      depth = Math.max(0, depth - 1);
      buffer = "";
      continue;
    }
    buffer += char;
  }

  return found;
}

function topLevelSelectors(css: string): string[] {
  return topLevelRules(css).flatMap((rule) => rule.selector.split(",").map((part) => part.trim()));
}

type Rule = { selector: string; body: string };

/** Top-level rule blocks, with their declarations, for duplicate detection. */
function topLevelRules(css: string): Rule[] {
  const text = stripKeyframes(css.replace(/\/\*[\s\S]*?\*\//g, ""));
  const rules: Rule[] = [];
  let depth = 0;
  let prelude = "";
  let body = "";
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === "{") {
      if (depth === 0) {
        body = "";
        depth = 1;
      } else {
        depth += 1;
        body += char;
      }
      continue;
    }
    if (char === "}") {
      depth = Math.max(0, depth - 1);
      if (depth === 0) {
        const selector = prelude.replace(/\s+/g, " ").trim();
        if (selector && !selector.startsWith("@")) rules.push({ selector, body });
        prelude = "";
      } else {
        body += char;
      }
      continue;
    }
    if (depth === 0) prelude += char;
    else body += char;
  }
  return rules;
}

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) files.push(...sourceFiles(path));
    else if (/\.(ts|tsx)$/.test(entry)) files.push(path);
  }
  return files;
}

describe("stylesheet split", () => {
  it("never redefines a workspace selector in globals or the landing sheet", () => {
    const shared = new Set([...selectors(GLOBALS), ...selectors(LANDING)]);
    const clashes = [...new Set(selectors(WORKSPACE))].filter((selector) => shared.has(selector));
    expect(clashes).toEqual([]);
  });

  it("never redefines a settings selector in the workspace sheet", () => {
    const shared = new Set(selectors(WORKSPACE));
    const clashes = [...new Set(selectors(SETTINGS))].filter((selector) => shared.has(selector));
    expect(clashes).toEqual([]);
  });

  it("has no copy-pasted top-level rule", () => {
    const rules = topLevelRules(WORKSPACE);
    const seen = new Map<string, number>();
    for (const rule of rules) {
      const key = `${rule.selector}|${rule.body.replace(/\s+/g, " ")}`;
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    const duplicates = [...seen.entries()].filter(([, count]) => count > 1).map(([key]) => key);
    expect(duplicates).toEqual([]);
  });

  it("keeps the removed chat-workspace class prefixes out of every sheet", () => {
    for (const css of [WORKSPACE, GLOBALS, LANDING, SETTINGS]) {
      const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
      expect(body).not.toMatch(/\.studio-/);
      expect(body).not.toMatch(/\.activity-/);
      expect(body).not.toMatch(/\.device-node\b/);
    }
  });

  it("no longer imports the deleted polish sheet", () => {
    const layout = readFileSync(join(APP, "layout.tsx"), "utf8");
    expect(layout).not.toContain("workspace-polish.css");
  });
});

describe("topology classes are defined", () => {
  // The topology tab shipped with renamed ws-* classes that had no rules at
  // all, so React Flow collapsed to zero height and the page rendered bare
  // legend text. Every ws-* (or mono-value) class the topology components
  // use must exist in workspace.css.
  const topologyFiles = [
    "src/components/lab/topology/TopologyTab.tsx",
    "src/components/lab/topology/TopologyToolbar.tsx",
    "src/components/lab/topology/TopologyLegend.tsx",
    "src/components/lab/topology/DeviceInspector.tsx",
    "src/components/topology/TopologyCanvas.tsx",
    "src/components/topology/DeviceNode.tsx",
  ];

  it("defines every topology class in workspace.css", () => {
    const used = new Set<string>();
    for (const file of topologyFiles) {
      const text = readFileSync(join(ROOT, file), "utf8");
      for (const match of text.matchAll(/className="([^"]+)"/g)) {
        for (const token of match[1].split(/\s+/)) {
          if (token.startsWith("ws-") || token === "mono-value") used.add(token);
        }
      }
    }
    expect(used.size).toBeGreaterThan(0);

    const missing = [...used].filter(
      (token) => !new RegExp(`\\.${token}(?![\\w-])`).test(WORKSPACE),
    );
    expect(missing).toEqual([]);
  });
});

describe("no dead workspace imports", () => {
  const removed = [
    "Workspace",
    "ActivityPanel",
    "LabsDialog",
    "LogDrawer",
    "ReportDialog",
    "RequestPanel",
    "TimelinePanel",
    "TopBar",
  ];

  it("does not reference any deleted chat-workspace component", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(join(ROOT, "src"))) {
      const text = readFileSync(file, "utf8");
      for (const name of removed) {
        if (text.includes(`components/workspace/${name}"`)) {
          offenders.push(`${relative(ROOT, file)} → ${name}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
