import { createDemoLab } from "@/lib/demo/seed";
import { errorMessage, fail, ok } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const lab = await createDemoLab();
    return ok({ lab }, { status: 201 });
  } catch (error) {
    return fail(500, errorMessage(error));
  }
}
