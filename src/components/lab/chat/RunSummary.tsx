"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronRight, CircleAlert } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Lab } from "@/lib/lab/schema";
import { labStats, pingMatrix } from "@/lib/lab/requirements";
import { parseRunSummary, runMetrics } from "@/lib/workspace/summary";

/**
 * The result of a run, read at a glance: one status line, the counts the lab
 * actually recorded, and only the notes that need a decision. The long
 * key/value log stays one click away instead of filling the transcript.
 */
export function RunSummary({ lab }: { lab: Lab }) {
  const parsed = parseRunSummary(lab.summary);
  const stats = labStats(lab);
  const pings = pingMatrix(lab);
  const { pings: _pings, ...scalarChecks } = lab.checks;
  const checks = Object.values(scalarChecks).filter(Boolean);
  const passed = checks.filter((check) => check?.ok).length;

  if (!parsed.headline && checks.length === 0) return null;

  const metrics = runMetrics({
    devices: stats.devices,
    links: stats.links,
    configurations: stats.configurations,
    pings,
    checks: checks.length,
    checksPassed: passed,
    labels: en.workspace.chat.summary.metrics,
  });

  const tone = lab.status === "deployed" ? "ok" : lab.status === "planned" ? "ok" : "warn";
  const badge =
    lab.status === "deployed"
      ? en.workspace.chat.summary.state.deployed
      : lab.status === "planned"
        ? en.workspace.chat.summary.state.planned
        : lab.status === "cancelled"
          ? en.workspace.chat.summary.state.cancelled
          : lab.status === "failed"
            ? en.workspace.chat.summary.state.failed
            : en.workspace.chat.summary.state.draft;

  return (
    <div className="ws-summary">
      <header className="ws-summary-head">
        <span className="ws-summary-badge" data-tone={tone}>
          {tone === "ok" ? <CheckCircle2 size={13} /> : <CircleAlert size={13} />}
          {badge}
        </span>
        {lab.mode === "plan" ? (
          <span className="ws-summary-mode">{en.workspace.chat.summary.planNote}</span>
        ) : null}
        <span className="ws-spacer" />
        <Link className="ws-summary-link" href={`/app/labs/${lab.id}/report`}>
          {en.workspace.chat.summary.openReport}
          <ArrowRight size={12} />
        </Link>
      </header>

      <dl className="ws-summary-metrics">
        {metrics.map((metric) => (
          <div className="ws-summary-metric" key={metric.id}>
            <dt>{metric.label}</dt>
            <dd>{metric.value}</dd>
          </div>
        ))}
      </dl>

      {parsed.notes.length > 0 ? (
        <section className="ws-summary-notes">
          <p className="ws-summary-caption">
            <AlertTriangle size={13} />
            {parsed.caption ?? en.workspace.chat.summary.notes}
          </p>
          <ul>
            {parsed.notes.map((note, index) => (
              <li key={`${index}-${note.text.slice(0, 24)}`}>
                {note.lead ? (
                  <>
                    <strong>{note.lead}.</strong> {note.text}
                  </>
                ) : (
                  note.text
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {parsed.details.length > 0 ? (
        <details className="ws-summary-more">
          <summary>
            <ChevronRight size={13} className="ws-summary-chevron" />
            {en.workspace.chat.summary.details}
          </summary>
          <dl>
            {parsed.details.map((detail, index) => (
              <div className="ws-summary-detail" key={`${index}-${detail.value.slice(0, 24)}`}>
                {detail.label ? <dt>{detail.label}</dt> : null}
                <dd className={detail.label ? undefined : "ws-summary-detail-wide"}>
                  {detail.value}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
    </div>
  );
}
