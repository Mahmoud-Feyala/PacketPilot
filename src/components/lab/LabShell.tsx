"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { en } from "@/lib/i18n/en";
import { LabProvider } from "./LabProvider";
import { useLab } from "./lab-context";
import { TopBar } from "@/components/app-shell/TopBar";
import { TabStrip } from "@/components/app-shell/TabStrip";

function Inner({ id, children }: { id: string; children: ReactNode }) {
  const { lab, loading, error, rename, refresh } = useLab();

  return (
    <>
      <TopBar lab={lab} onRename={rename} onRefresh={refresh} />
      {lab ? <TabStrip id={id} /> : null}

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
