import {
  capabilities,
  capabilitiesSources,
  capabilitiesUpdatedAt,
} from "@/lib/capabilities";
import { ok } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The capability matrix exactly as generated from recorded evidence. */
export async function GET() {
  return ok({
    updatedAt: capabilitiesUpdatedAt(),
    sources: capabilitiesSources(),
    capabilities: capabilities(),
  });
}
