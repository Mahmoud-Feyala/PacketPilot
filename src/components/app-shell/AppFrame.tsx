"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import type { Lab } from "@/lib/lab/schema";
import { en } from "@/lib/i18n/en";
import { redirectToLoginIfUnauthorized } from "@/lib/workspace/session";
import { TOAST_EVENT, type ToastDetail } from "@/lib/workspace/toast";
import { shortcutFor } from "@/lib/workspace/shortcuts";
import { Sidebar } from "./Sidebar";
import { CommandPalette } from "./CommandPalette";

export function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [labs, setLabs] = useState<Lab[]>([]);
  const [loading, setLoading] = useState(true);
  const [rail, setRail] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<ToastDetail | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/labs", { cache: "no-store" });
      if (await redirectToLoginIfUnauthorized(response)) return;
      if (!response.ok) return;
      const data = (await response.json()) as { labs?: Lab[] };
      setLabs(data.labs ?? []);
    } catch {
      // the list keeps its last good value
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, pathname]);

  useEffect(() => {
    try {
      setRail(localStorage.getItem("packetpilot-rail") === "true");
    } catch {
      // storage unavailable
    }
  }, []);

  const toggleRail = () => {
    setRail((value) => {
      const next = !value;
      try {
        localStorage.setItem("packetpilot-rail", String(next));
      } catch {
        // storage unavailable
      }
      return next;
    });
  };

  useEffect(() => {
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<ToastDetail>).detail;
      if (detail?.message) setToastMessage(detail);
    };
    window.addEventListener(TOAST_EVENT, onToast);
    return () => window.removeEventListener(TOAST_EVENT, onToast);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = shortcutFor(event, document.activeElement as HTMLElement);
      if (action?.type === "palette") {
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 5_000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  return (
    <div className="ws-frame" data-rail={rail ? "true" : "false"}>
      <Sidebar
        labs={labs}
        loading={loading}
        rail={rail}
        onToggleRail={toggleRail}
        onChanged={load}
      />
      <main className="ws-main">{children}</main>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} labs={labs} />

      {toastMessage ? (
        <div className="ws-toast" role="status" data-tone={toastMessage.tone ?? "info"}>
          <span>{toastMessage.message}</span>
          <button
            type="button"
            className="ws-icon-btn"
            aria-label={en.workspace.runLog.close}
            onClick={() => setToastMessage(null)}
          >
            <X size={13} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
