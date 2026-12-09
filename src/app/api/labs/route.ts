import { z } from "zod";
import { createLab, listLabs } from "@/lib/lab/store";
import { RunModeSchema } from "@/lib/lab/schema";
import { errorMessage, fail, ok, parseJson, requireSession } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CreateLab = z.object({
  prompt: z.string().trim().min(8).max(4000),
  title: z.string().trim().min(1).max(120).optional(),
  mode: RunModeSchema.default("plan"),
});

export async function GET(request: Request) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  try {
    return ok({ labs: await listLabs() });
  } catch (error) {
    return fail(500, errorMessage(error));
  }
}

export async function POST(request: Request) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  const parsed = await parseJson(request, CreateLab);
  if (!parsed.ok) return parsed.response;

  try {
    const title =
      parsed.data.title ??
      parsed.data.prompt.split(/\r?\n/)[0].slice(0, 80).trim();
    const lab = await createLab({
      title,
      prompt: parsed.data.prompt,
      mode: parsed.data.mode ?? "plan",
    });
    return ok({ lab }, { status: 201 });
  } catch (error) {
    return fail(500, errorMessage(error));
  }
}
