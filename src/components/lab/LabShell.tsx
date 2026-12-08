"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { en } from "@/lib/i18n/en";
import { LabProvider } from "./LabProvider";
import { useLab } from "./lab-context";
import { TopBar } from "@/components/app-shell/TopBar";
import { TabStrip } from "@/components/app-shell/TabStrip";
import { ContextPanel } from "./context/ContextPanel";

const CONTEXT_KEY = "packetpilot-context";

function Inner({ id, children }: { id: string; children: ReactNode }) {
  const { lab, loading, error, rename, refresh } = useLab();
  const pathname = usePathname();
  const [contextOpen, setContextOpen] = useState(false);

  useEffect(() => {
    try {
      setContextOpen(localStorage.getItem(CONTEXT_KEY) === "true");
    } catch {
      // storage unavailable; the panel stays closed
    }
  }, []);

  const toggleContext = useCallback(() => {
    setContextOpen((value) => {
      const next = !value;
      try {
        localStorage.setItem(CONTEXT_KEY, String(next));
      } catch {
        // storage unavailable
      }
      return next;
    });
  }, []);

  const closeContext = useCallback(() => {
    setContextOpen(false);
    try {
      localStorage.setItem(CONTEXT_KEY, "false");
    } catch {
      // storage unavailable
    }
  }, []);

  // The conversation is the lab home; the tab strip only belongs to the
  // secondary views so the chat keeps the full height.
  const onOverview = !pathname || pathname === `/app/labs/${id}` || pathname.endsWith("/overview");

  return (
    <>
      <TopBar
        lab={lab}
        onRename={rename}
        onRefresh={refresh}
        contextOpen={contextOpen}
        onToggleContext={lab ? toggleContext : undefined}
      />
      {lab && !onOverview ? <TabStrip id={id} /> : null}

      <div className="ws-lab-body" data-context={contextOpen ? "open" : "closed"}>
        <div className="ws-lab-pane">
          {!lab ? (
            <div className="ws-content">
              <div className="ws-empty">
                {error === "not-found" ? (
                  <>
                    <strong>{en.workspace.states.notFound}</strong>
                    <span>{en.workspace.states.notFoundBody}</span>
                    <Link className="ws-btn" href="/app">
                      {en.workspace.states.back}
                    </Link>
                  </>
                ) : error ? (
                  <>
                    <strong>{en.workspace.states.loadFailed}</strong>
                    <span>{error}</span>
                    <button type="button" className="ws-btn" onClick={() => void refresh()}>
                      {en.workspace.states.retry}
                    </button>
                  </>
                ) : loading ? (
                  <span>{en.workspace.states.loading}</span>
                ) : null}
              </div>
            </div>
          ) : (
            children
          )}
        </div>

        {lab ? <ContextPanel lab={lab} open={contextOpen} onClose={closeContext} /> : null}
      </div>
    </>
  );
}

export function LabShell({ id, children }: { id: string; children: ReactNode }) {
  return (
    <LabProvider id={id}>
      <Inner id={id}>{children}</Inner>
    </LabProvider>
  );
}
