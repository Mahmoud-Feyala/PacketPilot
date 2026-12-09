import { duplicateLab } from "@/lib/lab/store";
import { LAB_ID } from "@/lib/lab/schema";
import { errorMessage, fail, ok, requireSession } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  if (!LAB_ID.test(id)) return fail(400, "Invalid lab id.");
  try {
    const lab = await duplicateLab(id);
    if (!lab) return fail(404, "Lab not found.");
    return ok({ lab }, { status: 201 });
  } catch (error) {
    return fail(500, errorMessage(error));
  }
}
