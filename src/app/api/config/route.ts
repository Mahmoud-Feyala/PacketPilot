import { PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/config/product";
import { resolveModel } from "@/lib/opencode/model";
import { formatModel, parseFallbackModels } from "@/lib/opencode/fallback";
import { FALLBACK_AUTO } from "@/lib/env";
import { ok } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Runtime configuration the UI is allowed to display: product identity and the
 * model OpenCode is actually configured with. Nothing here is a copy literal.
 */
export async function GET() {
  const model = await resolveModel();
  return ok({
    product: { name: PRODUCT_NAME, tagline: PRODUCT_TAGLINE },
    model,
    fallbacks: parseFallbackModels().map(formatModel),
    fallbackAuto: FALLBACK_AUTO,
  });
}
