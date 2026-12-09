import fs from "node:fs/promises";
import path from "node:path";
import { resolveArtifactPath } from "@/lib/lab/store";
import { LAB_ID } from "@/lib/lab/schema";
import { fail, requireSession } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; file: string }> };

const TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".pkt": "application/x-packet-tracer",
};

export async function GET(request: Request, { params }: Params) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  const { id, file } = await params;
  if (!LAB_ID.test(id)) return fail(400, "Invalid lab id.");
  const decoded = decodeURIComponent(file);
  const target = resolveArtifactPath(id, decoded);
  if (!target) return fail(400, "Invalid artifact path.");

  try {
    const data = await fs.readFile(target);
    const type = TYPES[path.extname(target).toLowerCase()] ?? "application/octet-stream";
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": type,
        ...(path.extname(target).toLowerCase() === ".pkt"
          ? { "Content-Disposition": `attachment; filename="${encodeURIComponent(path.basename(target))}"` }
          : {}),
        "Cache-Control": "no-store",
        "Content-Length": String(data.byteLength),
      },
    });
  } catch {
    return fail(404, "Artifact not found.");
  }
}
