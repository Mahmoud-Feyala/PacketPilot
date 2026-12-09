import { cancelRun } from "@/lib/agent/runtime";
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
    await cancelRun(id);
    return ok({ cancelled: true });
  } catch (error) {
    return fail(500, errorMessage(error));
  }
}
