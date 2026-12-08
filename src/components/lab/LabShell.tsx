"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { en } from "@/lib/i18n/en";
import { shortcutFor } from "@/lib/workspace/shortcuts";
import { RUNLOG_EVENT } from "@/lib/workspace/events";
import { labHref } from "@/lib/workspace/routes";
import { LabProvider } from "./LabProvider";
import { useLab } from "./lab-context";
import { TopBar } from "@/components/app-shell/TopBar";
import { TabStrip } from "@/components/app-shell/TabStrip";
import { ContextPanel } from "./context/ContextPanel";
import { RunLogDrawer } from "./run/RunLogDrawer";

const CONTEXT_KEY = "packetpilot-context";

function Inner({ id, children }: { id: string; children: ReactNode }) {
  const { lab, loading, error, rename, refresh, logOpen, setLogOpen } = useLab();
  const pathname = usePathname();
  const router = useRouter();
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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = shortcutFor(event, document.activeElement as HTMLElement);
      if (!action) return;
      if (action.type === "tab") {
        event.preventDefault();
        router.push(labHref(id, action.tab));
      }
      if (action.type === "log") {
        event.preventDefault();
        setLogOpen(!logOpen);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [id, logOpen, router, setLogOpen]);

  useEffect(() => {
    const onRequest = () => setLogOpen(!logOpen);
    window.addEventListener(RUNLOG_EVENT, onRequest);
    return () => window.removeEventListener(RUNLOG_EVENT, onRequest);
  }, [logOpen, setLogOpen]);

  return (
    <>
      <TopBar
        lab={lab}
        onRename={rename}
        onRefresh={refresh}
        contextOpen={contextOpen}
        onToggleContext={lab ? toggleContext : undefined}
        logOpen={logOpen}
        onToggleLog={lab ? () => setLogOpen(!logOpen) : undefined}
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

      <RunLogDrawer />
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
