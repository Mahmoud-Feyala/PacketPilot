import { createDemoLab } from "@/lib/demo/seed";
import { errorMessage, fail, ok, requireSession } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  try {
    const lab = await createDemoLab();
    return ok({ lab }, { status: 201 });
  } catch (error) {
    return fail(500, errorMessage(error));
  }
}
