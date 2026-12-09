import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { LABS_DIR, ARTIFACTS_DIR, DEMO_DIR } from "../env";
import { LabSchema, LAB_ID, type Artifact, type Lab, type UiEvent } from "./schema";
import { cleanTitle } from "./format";

export function newLabId(): string {
  return `lab_${randomBytes(4).toString("hex")}`;
}

export function assertLabId(id: string): string {
  if (!LAB_ID.test(id)) throw new Error("Invalid lab id.");
  return id;
}

export function labDir(id: string): string {
  return path.join(LABS_DIR, assertLabId(id));
}

/**
 * Write a file atomically: content lands in a temp sibling first and is then
 * renamed over the target, so a crash mid-write never leaves a torn lab.json
 * (which readLab would then silently treat as "no such lab").
 */
export async function writeFileAtomic(
  target: string,
  data: string,
): Promise<void> {
  const dir = path.dirname(target);
  await fs.mkdir(dir, { recursive: true });
  const tmp = path.join(
    dir,
    `.${path.basename(target)}.tmp-${randomBytes(4).toString("hex")}`,
  );
  try {
    await fs.writeFile(tmp, data, "utf8");
    await fs.rename(tmp, target);
  } catch (error) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    throw error;
  }
}

export async function ensureDataDirs(): Promise<void> {
  await Promise.all([
    fs.mkdir(LABS_DIR, { recursive: true }),
    fs.mkdir(ARTIFACTS_DIR, { recursive: true }),
    fs.mkdir(DEMO_DIR, { recursive: true }),
  ]);
}

export async function readLab(id: string): Promise<Lab | null> {
  try {
    const raw = await fs.readFile(path.join(labDir(id), "lab.json"), "utf8");
    const parsed = LabSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    const lab = parsed.data;
    // Self-heal: a deploy whose .pkt was saved by the bridge but never
    // imported (path-format miss in the tool text) still has the file under
    // the artifacts roots — adopt it so the project card offers the download.
    if (!lab.artifacts.some((item) => /\.pkt$/i.test(item.file))) {
      const file = `${id}.pkt`;
      let foundPath: string | null = null;
      for (const candidate of [path.join(ARTIFACTS_DIR, "labs", id, file), path.join(ARTIFACTS_DIR, `labs_${id}`, file)]) {
        const stat = await fs.stat(candidate).catch(() => null);
        if (stat?.isFile() && stat.size > 0) { foundPath = candidate; break; }
      }
      if (foundPath) {
        const targetDir = path.join(labDir(id), "artifacts");
        await fs.mkdir(targetDir, { recursive: true }).catch(() => undefined);
        await fs.copyFile(foundPath, path.join(targetDir, file)).catch(() => undefined);
        const copied = await fs.stat(path.join(targetDir, file)).catch(() => null);
        if (copied?.isFile() && copied.size > 0) {
          lab.artifacts.push({ name: file, file, bytes: copied.size, at: Math.round(copied.mtimeMs) });
        }
      }
    }
    return lab;
  } catch {
    return null;
  }
}

export async function writeLab(lab: Lab): Promise<void> {
  const dir = labDir(lab.id);
  await fs.mkdir(dir, { recursive: true });
  const next = { ...lab, updatedAt: Date.now() };
  await writeFileAtomic(
    path.join(dir, "lab.json"),
    JSON.stringify(next, null, 2),
  );
}

export async function listLabs(): Promise<Lab[]> {
  await ensureDataDirs();
  const entries = await fs.readdir(LABS_DIR, { withFileTypes: true });
  const labs: Lab[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !LAB_ID.test(entry.name)) continue;
    const lab = await readLab(entry.name);
    if (lab) labs.push(lab);
  }
  return labs.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function createLab(input: {
  title: string;
  prompt: string;
  mode: "plan" | "deploy";
  demo?: boolean;
}): Promise<Lab> {
  await ensureDataDirs();
  const now = Date.now();
  const lab: Lab = {
    id: newLabId(),
    title: input.title,
    prompt: input.prompt,
    mode: input.mode,
    status: "draft",
    demo: input.demo ?? false,
    createdAt: now,
    updatedAt: now,
    plan: null,
    checks: {},
    artifacts: [],
    configurations: [],
    notes: [],
    cancelRequested: false,
  };
  await writeLab(lab);
  return lab;
}

export async function appendEvent(id: string, event: UiEvent): Promise<void> {
  const dir = labDir(id);
  await fs.mkdir(dir, { recursive: true });
  await fs.appendFile(
    path.join(dir, "events.jsonl"),
    `${JSON.stringify(event)}\n`,
    "utf8",
  );
}

export async function readEvents(id: string): Promise<UiEvent[]> {
  try {
    const raw = await fs.readFile(path.join(labDir(id), "events.jsonl"), "utf8");
    const events: UiEvent[] = [];
    for (const line of raw.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        events.push(JSON.parse(line));
      } catch {
        // ignore a torn last line
      }
    }
    return events;
  } catch {
    return [];
  }
}

export async function savePlanFile(id: string, plan: unknown): Promise<void> {
  await writeFileAtomic(
    path.join(labDir(id), "plan.json"),
    JSON.stringify(plan, null, 2),
  );
}

/** Store the generated report inside the served artifact folder. */
export async function saveReportArtifact(id: string, markdown: string): Promise<Artifact> {
  const safeId = assertLabId(id);
  const dir = path.join(labDir(safeId), "artifacts");
  await fs.mkdir(dir, { recursive: true });
  const file = "report.md";
  await writeFileAtomic(path.join(dir, file), markdown);
  return {
    name: "Lab report (Markdown)",
    file,
    bytes: Buffer.byteLength(markdown, "utf8"),
    at: Date.now(),
    purpose: "other",
  };
}

/** Resolve an artifact returned by the MCP inside this lab's artifact root. */
export async function importArtifact(
  id: string,
  absolutePath: string,
  purpose?: "topology" | "connectivity" | "configuration" | "other",
  device?: string,
): Promise<{
  name: string;
  file: string;
  bytes: number;
  at: number;
  purpose?: typeof purpose;
  device?: string;
} | null> {
  const safeId = assertLabId(id);
  const roots = [
    path.resolve(ARTIFACTS_DIR, "labs", safeId),
    path.resolve(ARTIFACTS_DIR, `labs_${safeId}`),
  ];
  const source = path.resolve(absolutePath);
  if (!roots.some((root) => source.startsWith(root + path.sep))) return null;
  const stat = await fs.stat(source).catch(() => null);
  if (!stat?.isFile() || stat.size === 0) return null;
  const dir = labDir(safeId);
  const targetDir = path.join(dir, "artifacts");
  await fs.mkdir(targetDir, { recursive: true });
  const name = path.basename(source);
  const target = path.join(targetDir, name);
  const tmp = path.join(
    targetDir,
    `.${name}.tmp-${randomBytes(4).toString("hex")}`,
  );
  try {
    await fs.copyFile(source, tmp);
    await fs.rename(tmp, target);
  } catch (error) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    throw error;
  }
  return { name, file: name, bytes: stat.size, at: Date.now(), purpose, device };
}

export function resolveArtifactPath(id: string, file: string): string | null {
  const safeId = assertLabId(id);
  const base = path.resolve(labDir(safeId), "artifacts");
  const target = path.resolve(base, file);
  if (!target.startsWith(base + path.sep)) return null;
  return target;
}

export function artifactSrc(id: string, file: string): string {
  return `/api/labs/${id}/artifacts/${encodeURIComponent(file)}`;
}

/**
 * Delete a lab directory, including its events, artifacts and plan.
 * Returns false when the lab is not on disk, so the route can answer 404.
 */
export async function deleteLab(id: string): Promise<boolean> {
  const dir = labDir(id);
  const stat = await fs.stat(dir).catch(() => null);
  if (!stat?.isDirectory()) return false;
  await fs.rm(dir, { recursive: true, force: true });
  return true;
}

/**
 * Copy a lab as a new draft. The plan is kept so the copy opens with a
 * topology; checks, events, configurations, artifacts and the agent summary
 * are dropped because they describe the original run, not the copy.
 */
export async function duplicateLab(id: string): Promise<Lab | null> {
  const source = await readLab(id);
  if (!source) return null;
  const now = Date.now();
  const copy: Lab = {
    ...source,
    id: newLabId(),
    title: `${cleanTitle(source.prompt || source.title)} (copy)`,
    status: "draft",
    createdAt: now,
    updatedAt: now,
    checks: {},
    artifacts: [],
    configurations: [],
    notes: [],
    summary: undefined,
    error: undefined,
    cancelRequested: false,
  };
  await writeLab(copy);
  if (copy.plan) await savePlanFile(copy.id, copy.plan);
  return copy;
}
