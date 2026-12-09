import { z } from "zod";
import { startRun } from "@/lib/agent/runtime";
import { readLab, writeLab } from "@/lib/lab/store";
import { LAB_ID, RunModeSchema } from "@/lib/lab/schema";
import { errorMessage, fail, ok, parseJson, requireSession } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const RunRequest = z.object({
  mode: RunModeSchema.optional(),
  prompt: z.string().trim().min(8).max(4000).optional(),
});

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  if (!LAB_ID.test(id)) return fail(400, "Invalid lab id.");

  const parsed = await parseJson(request, RunRequest);
  if (!parsed.ok) return parsed.response;

  const lab = await readLab(id);
  if (!lab) return fail(404, "Lab not found.");

  try {
    if (parsed.data.prompt && parsed.data.prompt !== lab.prompt) {
      await writeLab({ ...lab, prompt: parsed.data.prompt });
    }
    const updated = await startRun(id, parsed.data.mode ?? lab.mode);
    return ok({ lab: updated });
  } catch (error) {
    return fail(500, errorMessage(error));
  }
}
