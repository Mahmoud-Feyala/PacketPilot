import { redirect } from "next/navigation";
import { DEFAULT_TAB, labHref } from "@/lib/workspace/routes";

export default async function LabPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(labHref(id, DEFAULT_TAB));
}
