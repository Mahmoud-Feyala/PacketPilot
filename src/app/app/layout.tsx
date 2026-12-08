import type { ReactNode } from "react";
import { AppFrame } from "@/components/app-shell/AppFrame";
import "../workspace.css";

export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppFrame>{children}</AppFrame>;
}
