import { buildReport } from "@/lib/lab/report";
import { buildPrintDocument } from "@/lib/lab/print-document";
import { cleanTitle, formatDate } from "@/lib/lab/format";
import { readLab } from "@/lib/lab/store";
import { LAB_ID } from "@/lib/lab/schema";
import { requireSession } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * The exact document the "Save PDF" button prints. It is loaded in a hidden
 * iframe so the print dialog sees a report-only page, never the app shell.
 */
export async function GET(request: Request, { params }: Params) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  if (!LAB_ID.test(id)) {
    return new Response("Invalid lab id.", { status: 400 });
  }
  const lab = await readLab(id);
  if (!lab) return new Response("Lab not found.", { status: 404 });

  const document = buildPrintDocument({
    title: `${cleanTitle(lab.title)} — Report`,
    labId: lab.id,
    markdown: buildReport(lab),
    imageBase: `/api/labs/${lab.id}/artifacts/`,
    generated: formatDate(Date.now()),
  });

  return new Response(document, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
