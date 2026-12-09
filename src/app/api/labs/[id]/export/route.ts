import fs from "node:fs/promises";
import path from "node:path";
import { LAB_ID } from "@/lib/lab/schema";
import { readLab, writeLab, ensureDataDirs, importArtifact } from "@/lib/lab/store";
import { getService, sendPrompt, listMessages } from "@/lib/opencode/client";
import {
  createSessionTryingModels,
  isUsageLimitError,
  messageUsageLimit,
  ModelFallbackRouter,
  switchToNextModel,
} from "@/lib/opencode/fallback";
import { collectTools, findTool, isBridgeConnected, lastAssistantText } from "@/lib/agent/extract";
import { en } from "@/lib/i18n/en";
import { ARTIFACTS_DIR } from "@/lib/env";
import { fail, ok, requireSession } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const EXPORT_TIMEOUT_MS = 280_000;
const POLL_INTERVAL_MS = 1_000;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  if (!LAB_ID.test(id)) return fail(400, "Invalid lab id.");

  const lab = await readLab(id);
  if (!lab) return fail(404, "Lab not found.");
  if (lab.demo) {
    return fail(409, "Recorded demo labs cannot be exported as live Packet Tracer projects.");
  }
  if (lab.status !== "deployed" || !lab.checks.deploy?.ok) {
    return fail(409, "Export requires a successfully deployed and verified live lab.");
  }

  let service: Awaited<ReturnType<typeof getService>> | null = null;
  let sessionID: string | null = null;
  try {
    await ensureDataDirs();
    service = await getService();
    const router = new ModelFallbackRouter();
    const session = await createSessionTryingModels(
      {
        title: `PacketPilot export — ${lab.title}`,
        directory: process.cwd(),
        agent: "network-architect",
      },
      router,
    );
    sessionID = session.id;

    const filename = `${id}.pkt`;
    const directory = path.join(ARTIFACTS_DIR, "labs", id);
    await fs.mkdir(directory, { recursive: true });
    const targetExists = await fs.stat(path.join(directory, filename)).then((s) => s.isFile()).catch(() => false);
    const exportPrompt = `EXPORT REAL PACKET TRACER PROJECT\nLAB: ${id}\n1. Call pt_bridge_status. Stop if the bridge is not CONNECTED.\n2. Call pt_save_project with filename "${filename}", directory "${directory}", overwrite ${targetExists}.\n3. Report only the real tool result and the absolute saved path. Do not claim success unless pt_save_project succeeds.`;

    // Send the export prompt, switching models when the current one is out
    // of usage. False = every fallback is exhausted.
    const sendExportPrompt = async (): Promise<boolean> => {
      for (;;) {
        try {
          await sendPrompt(session.id, exportPrompt);
          return true;
        } catch (error) {
          if (!isUsageLimitError(error)) throw error;
          const switched = await switchToNextModel(session.id, router).catch(
            () => null,
          );
          if (!switched) return false;
        }
      }
    };
    const promptAfterSwitch = async (): Promise<boolean> => {
      const switched = await switchToNextModel(session.id, router).catch(
        () => null,
      );
      if (!switched) return false;
      return sendExportPrompt();
    };

    if (!(await sendExportPrompt())) {
      return fail(502, en.errors.modelFallbackUnavailable);
    }

    const deadline = Date.now() + EXPORT_TIMEOUT_MS;
    let tools: ReturnType<typeof collectTools> = [];
    let bridge: ReturnType<typeof findTool>;
    let save: ReturnType<typeof findTool>;

    let handledThrough = 0;
    while (Date.now() < deadline) {
      const messages = await listMessages(session.id);
      tools = collectTools(messages);
      bridge = findTool(tools, "pt_bridge_status");
      save = findTool(tools, "pt_save_project");

      if (bridge?.status === "error" || save?.status === "error") break;
      if (bridge?.status === "completed" && !isBridgeConnected(bridge.text)) break;
      if (save?.status === "completed") break;

      const fresh = messages.slice(handledThrough);
      if (
        messageUsageLimit(fresh) ||
        isUsageLimitError(lastAssistantText(fresh))
      ) {
        handledThrough = messages.length;
        if (!(await promptAfterSwitch())) {
          return fail(502, en.errors.modelFallbackUnavailable);
        }
        continue;
      }
      await wait(POLL_INTERVAL_MS);
    }

    if (!bridge || bridge.status !== "completed" || !isBridgeConnected(bridge.text)) {
      return fail(502, bridge?.text || "Packet Tracer bridge did not confirm CONNECTED.");
    }

    if (save?.status !== "completed") {
      return fail(
        502,
        save?.text || "pt_save_project did not return a successful result before the export timed out.",
      );
    }

    const pathMatch = save.text.match(/[A-Za-z]:[\\/][^\r\n"<>|]+\.pkt/i);
    const absolutePath = pathMatch?.[0] ?? path.join(directory, filename);
    const stat = await fs.stat(absolutePath).catch(() => null);
    if (!stat?.isFile() || stat.size === 0) {
      return fail(502, "The save tool completed but no genuine .pkt file was found.");
    }

    const artifact = await importArtifact(id, absolutePath);
    if (!artifact) return fail(502, "The generated file could not be contained inside this lab's artifact folder.");

    await writeLab({
      ...lab,
      artifacts: [...lab.artifacts.filter((item) => item.name !== artifact.name), artifact],
      notes: [...lab.notes.filter((note) => !note.startsWith("Export:")), `Export: ${artifact.name}`],
    });

    return ok({ ok: true, artifact, path: artifact.file });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Packet Tracer export failed.";
    return fail(502, message);
  } finally {
    if (service && sessionID) {
      await service.client.session.remove({ sessionID }).catch(() => undefined);
    }
  }
}
