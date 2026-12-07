import { getService } from "@/lib/opencode/client";
import { errorMessage, ok } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const service = await getService(true);
    return ok({
      opencode: {
        ok: true,
        version: service.version,
        url: service.url,
      },
    });
  } catch (error) {
    return ok({
      opencode: {
        ok: false,
        error: errorMessage(error),
      },
    });
  }
}
