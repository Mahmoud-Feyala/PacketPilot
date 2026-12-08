import { redirect } from "next/navigation";
import { labHref } from "@/lib/workspace/routes";

/** Old chat links open the same lab's overview. */
export default async function LegacyChatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(labHref(id));
}
