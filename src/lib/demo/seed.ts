import fs from "node:fs/promises";
import path from "node:path";
import { DEMO_DIR } from "../env";
import { newLabId, writeLab } from "../lab/store";
import { LabSchema, type Lab } from "../lab/schema";
import { appendEvent } from "../lab/store";
import { labDir } from "../lab/store";

export async function createDemoLab(): Promise<Lab> {
  const fixture = JSON.parse(
    await fs.readFile(path.join(DEMO_DIR, "lab.json"), "utf8"),
  ) as Omit<Lab, "id" | "createdAt" | "updatedAt">;

  const id = newLabId();
  const now = Date.now();
  const lab: Lab = {
    ...LabSchema.parse(fixture),
    id,
    demo: true,
    status: "deployed",
    summary:
      "Recorded demo data only. It illustrates the report flow; no live Packet Tracer operation was run for this session.",
    createdAt: now,
    updatedAt: now,
  };

  const sourceEvents = await fs
    .readFile(path.join(DEMO_DIR, "events.jsonl"), "utf8")
    .catch(() => "");

  const dir = labDir(id);
  await fs.mkdir(path.join(dir, "artifacts"), { recursive: true });

  const sourceArtifacts = path.join(DEMO_DIR, "artifacts");
  const files = await fs.readdir(sourceArtifacts).catch(() => [] as string[]);
  for (const file of files) {
    await fs.copyFile(
      path.join(sourceArtifacts, file),
      path.join(dir, "artifacts", file),
    );
  }

  await writeLab({
    ...lab,
    artifacts: lab.artifacts.map((artifact) => ({ ...artifact, at: now })),
  });

  for (const line of sourceEvents.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      await appendEvent(id, JSON.parse(line));
    } catch {
      // skip malformed fixture line
    }
  }

  return lab;
}
