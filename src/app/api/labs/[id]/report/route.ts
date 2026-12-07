import { buildReport } from "@/lib/lab/report";
import { readLab, saveReportFile } from "@/lib/lab/store";
import { LAB_ID } from "@/lib/lab/schema";
import { errorMessage, fail, ok } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  const { id } = await params;
  if (!LAB_ID.test(id)) return fail(400, "Invalid lab id.");
  const lab = await readLab(id);
  if (!lab) return fail(404, "Lab not found.");

  try {
    const markdown = buildReport(lab);
    await saveReportFile(id, markdown);
    return ok({ markdown });
  } catch (error) {
    return fail(500, errorMessage(error));
  }
}
