"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Copy, X } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { useLab } from "../lab-context";
import { problemRows, runLogRows, runLogText } from "@/lib/workspace/runlog";
import { toast } from "@/lib/workspace/toast";

const LEVEL_LABEL = {
  ok: en.status.ok,
  warn: en.status.warn,
  err: en.status.error,
  info: "Info",
} as const;

/**
 * The drawer reads the saved event stream. Severity comes from the event type,
 * and raw output stays collapsed until it is asked for.
 */
export function RunLogDrawer() {
  const { events, logOpen, setLogOpen } = useLab();
  const [problemsOnly, setProblemsOnly] = useState(false);
  const rows = useMemo(() => runLogRows(events), [events]);
  const shown = problemsOnly ? problemRows(rows) : rows;

  useEffect(() => {
    if (!logOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLogOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [logOpen, setLogOpen]);

  if (!logOpen) return null;

  const copy = () => {
    void navigator.clipboard?.writeText(runLogText(rows));
    toast(en.workspace.runLog.copied);
  };

  return (
    <section className="ws-log" role="dialog" aria-label={en.workspace.runLog.title}>
      <header className="ws-log-head">
        <strong>{en.workspace.runLog.title}</strong>
        <span className="ws-log-count">{rows.length}</span>
        <span className="ws-spacer" />
        <button
          type="button"
          className="ws-btn"
          data-size="sm"
          data-active={problemsOnly ? "true" : "false"}
          aria-pressed={problemsOnly}
          onClick={() => setProblemsOnly((value) => !value)}
        >
          <AlertTriangle size={13} />
          {problemsOnly ? en.workspace.runLog.all : en.workspace.runLog.problems}
        </button>
        <button type="button" className="ws-btn" data-size="sm" onClick={copy} disabled={rows.length === 0}>
          <Copy size={13} />
          {en.workspace.runLog.copy}
        </button>
        <button
          type="button"
          className="ws-icon-btn"
          aria-label={en.workspace.runLog.close}
          title={en.workspace.runLog.hide}
          onClick={() => setLogOpen(false)}
        >
          <X size={14} />
        </button>
      </header>

      <div className="ws-log-body">
        {shown.length === 0 ? (
          <p className="ws-note">
            {problemsOnly ? en.workspace.runLog.noProblems : en.workspace.runLog.empty}
          </p>
        ) : (
          shown.map((row) => (
            <details className="ws-log-row" data-severity={row.severity} key={row.seq}>
              <summary>
                <span className="ws-log-seq">{String(row.seq).padStart(3, "0")}</span>
                <span className="ws-log-time">
                  {new Date(row.at).toISOString().slice(11, 19)}
                </span>
                <span className="ws-log-level">{LEVEL_LABEL[row.severity]}</span>
                <span className="ws-log-label">{row.label}</span>
              </summary>
              <div className="ws-log-detail">
                <span className="ws-log-detail-title">{en.workspace.runLog.details}</span>
                <pre>{row.text || row.detail || en.workspace.chat.toolNoOutput}</pre>
              </div>
            </details>
          ))
        )}
      </div>
    </section>
  );
}
