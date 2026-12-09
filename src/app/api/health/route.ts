import { getService } from "@/lib/opencode/client";
import { errorMessage, ok } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const server = {
    uptimeSeconds: Math.round(process.uptime()),
    now: new Date().toISOString(),
  };
  try {
    const service = await getService(true);
    return ok({
      ...server,
      opencode: {
        ok: true,
        version: service.version,
        url: service.url,
      },
    });
  } catch (error) {
    return ok({
      ...server,
      opencode: {
        ok: false,
        error: errorMessage(error),
      },
    });
  }
}
