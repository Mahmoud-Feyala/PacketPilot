import { z } from "zod";
import { deleteLab, readEvents, readLab, writeLab } from "@/lib/lab/store";
import { LAB_ID } from "@/lib/lab/schema";
import { errorMessage, fail, ok, parseJson, requireSession } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  if (!LAB_ID.test(id)) return fail(400, "Invalid lab id.");
  const lab = await readLab(id);
  if (!lab) return fail(404, "Lab not found.");
  const events = await readEvents(id);
  return ok({ lab, events });
}

const PatchLab = z.object({
  title: z.string().trim().min(1).max(120),
});

export async function PATCH(request: Request, { params }: Params) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  if (!LAB_ID.test(id)) return fail(400, "Invalid lab id.");
  const parsed = await parseJson(request, PatchLab);
  if (!parsed.ok) return parsed.response;
  const lab = await readLab(id);
  if (!lab) return fail(404, "Lab not found.");
  try {
    await writeLab({ ...lab, title: parsed.data.title });
    return ok({ lab: { ...lab, title: parsed.data.title } });
  } catch (error) {
    return fail(500, errorMessage(error));
  }
}

/** Remove a lab and everything stored under its directory. */
export async function DELETE(request: Request, { params }: Params) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  if (!LAB_ID.test(id)) return fail(400, "Invalid lab id.");
  try {
    const removed = await deleteLab(id);
    if (!removed) return fail(404, "Lab not found.");
    return ok({ ok: true, id });
  } catch (error) {
    return fail(500, errorMessage(error));
  }
}
