import { probeBridge } from "@/lib/agent/runtime";
import { errorMessage, fail, ok, requireSession } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  try {
    const result = await probeBridge(true);
    return ok(result);
  } catch (error) {
    return fail(503, errorMessage(error));
  }
}
