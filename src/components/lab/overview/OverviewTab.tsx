"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, ChevronRight } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { useLab } from "../lab-context";
import { assessLab } from "@/lib/lab/requirements";
import { cleanTitle } from "@/lib/lab/format";
import { currentStage, runStages } from "@/lib/lab/stages";
import { labHref } from "@/lib/workspace/routes";
import { MarkdownLite } from "@/components/workspace/MarkdownLite";
import { RunStepper } from "./RunStepper";

export function OverviewTab() {
  const { lab, events, running, cancel } = useLab();
  if (!lab) return null;

  const assessment = assessLab(lab);
  const checks = Object.values(lab.checks);
  const passed = checks.filter((check) => check.ok).length;
  const issues = assessment.deviations.slice(0, 3);
  const stages = runStages({
    mode: lab.mode,
    status: lab.status,
    running,
    // A plan from an earlier run is not proof for the run in progress.
    hasPlan: !running && Boolean(lab.plan),
    checks: lab.checks,
    events,
  });
  const stage = currentStage(stages);
  const heading =
    assessment.summary.total === 0
      ? cleanTitle(lab.prompt || lab.title)
      : `${assessment.healthLabel}. ${assessment.summary.met} of ${assessment.summary.total} requirements met.`;

  return (
    <div className="ws-content">
      <div className="ws-page">
        <h1 className="ws-visually-hidden">{cleanTitle(lab.prompt || lab.title)}</h1>

        {running ? (
          <RunStepper
            variant="detailed"
            stages={stages}
            current={stage}
            running={running}
            onCancel={cancel}
          />
        ) : (
          <>
            <p className="ws-summary ws-summary-lead">{heading}</p>

            <div className="ws-stats">
              <div className="ws-stat">
                <strong>{assessment.stats.devices}</strong>
                <span>{en.canvas.devices}</span>
              </div>
              <div className="ws-stat">
                <strong>{assessment.stats.links}</strong>
                <span>{en.canvas.links}</span>
              </div>
              <div className="ws-stat">
                <strong>
                  {assessment.summary.met}/{assessment.summary.total}
                </strong>
                <span>{en.report.requirementsMet}</span>
              </div>
              <div className="ws-stat">
                <strong>
                  {passed}/{checks.length}
                </strong>
                <span>{en.report.testsPassed}</span>
              </div>
            </div>

            <section className="ws-section">
              <h2 className="ws-section-title">
                <span>{en.workspace.overview.issues}</span>
                {assessment.deviations.length > 3 ? (
                  <Link href={labHref(lab.id, "tests")} className="ws-btn" data-size="sm">
                    {en.workspace.overview.viewAll}
                    <ArrowRight size={12} />
                  </Link>
                ) : null}
              </h2>
              {issues.length === 0 ? (
                <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
                  {en.workspace.overview.noIssues}
                </p>
              ) : (
                <ul className="ws-issues">
                  {issues.map((deviation) => (
                    <li key={deviation.title}>
                      <AlertTriangle size={14} className="ws-issue-icon" />
                      <div>
                        <strong>{deviation.title}</strong>
                        <p>{deviation.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="ws-section">
              <h2 className="ws-section-title">
                <span>{en.workspace.stages.title}</span>
              </h2>
              <RunStepper
                variant="compact"
                stages={stages}
                current={stage}
                running={running}
              />
            </section>

            <section className="ws-section">
              <details className="ws-disclosure">
                <summary>
                  <ChevronRight size={14} />
                  {en.workspace.overview.request}
                </summary>
                <div className="ws-disclosure-body">
                  <MarkdownLite text={lab.prompt} />
                </div>
              </details>
              {lab.summary ? (
                <details className="ws-disclosure">
                  <summary>
                    <ChevronRight size={14} />
                    {en.workspace.overview.notes}
                  </summary>
                  <div className="ws-disclosure-body">
                    <MarkdownLite text={lab.summary} />
                  </div>
                </details>
              ) : null}
            </section>

            <div className="ws-actions">
              <Link className="ws-btn" href={labHref(lab.id, "topology")}>
                {en.workspace.overview.openTopology}
              </Link>
              <Link className="ws-btn" href={labHref(lab.id, "report")}>
                {en.workspace.overview.viewReport}
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
