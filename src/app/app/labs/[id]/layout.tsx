import type { ReactNode } from "react";
import { LabShell } from "@/components/lab/LabShell";

export default async function LabLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LabShell id={id}>{children}</LabShell>;
}
