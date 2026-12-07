"use client";

import {
  Check,
  Circle,
  CloudOff,
  Download,
  FileText,
  Loader2,
  Minus,
  X,
} from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Lab, UiEvent } from "@/lib/lab/schema";
import { artifactSrc } from "@/lib/lab/url";
import { planCounts } from "@/lib/plan/schema";

type StepState = "ok" | "err" | "run" | "idle" | "skip";

function StepIcon({ state }: { state: StepState }) {
  if (state === "ok") return <Check size={11} strokeWidth={2.4} />;
  if (state === "err") return <X size={11} strokeWidth={2.4} />;
  if (state === "run") return <Loader2 size={11} className="btn-spin" />;
  if (state === "skip") return <Minus size={11} />;
  return <Circle size={7} fill="currentColor" />;
}

function Step({
  name,
  state,
  detail,
  ms,
}: {
  name: string;
  state: StepState;
  detail?: string;
  ms?: number;
}) {
  return (
    <div className="step" data-state={state}>
      <span className="step-icon">
        <StepIcon state={state} />
      </span>
      <span style={{ minWidth: 0 }}>
        <div className="step-name">{name}</div>
        {detail ? <div className="step-detail">{detail}</div> : null}
      </span>
      <span className="step-state">
        {ms !== undefined
          ? `${(ms / 1000).toFixed(1)}s`
          : state === "ok"
            ? en.timeline.done
            : state === "err"
              ? en.timeline.failed
              : state === "run"
                ? en.timeline.running
                : state === "skip"
                  ? en.timeline.skipped
                  : "—"}
      </span>
    </div>
  );
}

function firstLine(text?: string): string | undefined {
  if (!text) return undefined;
  const line = text.split(/\r?\n/).find((item) => item.trim().length > 0);
  return line?.trim().slice(0, 70);
}

export function TimelinePanel({
  lab,
  events,
  onExport,
}: {
  lab: Lab | null;
  events: UiEvent[];
  onExport: () => void;
}) {
  const running =
    lab?.status === "running" ||
    (events.some((event) => event.type === "run.start") &&
      !events.some((event) =>
        ["run.ok", "run.error", "run.cancelled"].includes(event.type),
      ));

  const start = events.find((event) => event.type === "run.start")?.at;
  const end = [...events]
    .reverse()
    .find((event) => ["run.ok", "run.error", "run.cancelled"].includes(event.type))?.at;
  const duration = start && end ? end - start : undefined;

  const counts = lab?.plan ? planCounts(lab.plan) : null;

  const bridgeState: StepState = lab?.checks.bridge
    ? lab.checks.bridge.ok
      ? "ok"
      : "err"
    : running
      ? "run"
      : "idle";
  const planState: StepState = lab?.plan
    ? "ok"
    : running
      ? "run"
      : lab?.status === "failed"
        ? "err"
        : "idle";
  const validateState: StepState = lab?.checks.validation
    ? lab.checks.validation.ok
      ? "ok"
      : "err"
    : running
      ? "run"
      : "idle";
  const deployState: StepState =
    lab?.mode === "plan"
      ? "skip"
      : lab?.checks.deploy
        ? lab.checks.deploy.ok
          ? "ok"
          : "err"
        : running
          ? "run"
          : "idle";
  const verifyState: StepState =
    lab?.checks.connectivity && lab?.checks.health
      ? lab.checks.connectivity.ok && lab.checks.health.ok
        ? "ok"
        : "err"
      : lab?.mode === "plan"
        ? "skip"
        : running
          ? "run"
          : "idle";

  return (
    <section className="panel side" style={{ borderLeft: "1px solid var(--border)" }}>
      <div className="panel-head">
        <h2>{en.timeline.title}</h2>
        <span className="spacer" />
        {duration ? (
          <span className="hint mono">
            {en.timeline.duration} {(duration / 1000).toFixed(1)}s
          </span>
        ) : null}
        <button
          type="button"
          className="icon-btn"
          title={en.report.export}
          onClick={onExport}
          disabled={!lab}
        >
          <Download size={14} />
        </button>
      </div>

      <div className="panel-body">
        <div className="side-body">
          {!lab ? (
            <div className="empty">{en.request.empty}</div>
          ) : (
            <>
              <div className="steps">
                <Step
                  name={en.timeline.bridge}
                  state={bridgeState}
                  detail={firstLine(lab.checks.bridge?.text)}
                />
                <Step
                  name={en.timeline.plan}
                  state={planState}
                  detail={
                    counts
                      ? `${counts.devices} ${en.canvas.devices} · ${counts.links} ${en.canvas.links}`
                      : undefined
                  }
                />
                <Step
                  name={en.timeline.validate}
                  state={validateState}
                  detail={firstLine(lab.checks.validation?.text)}
                />
                <Step
                  name={en.timeline.deploy}
                  state={deployState}
                  detail={firstLine(lab.checks.deploy?.text)}
                />
                <Step
                  name={en.timeline.verify}
                  state={verifyState}
                  detail={firstLine(lab.checks.connectivity?.text)}
                />
              </div>

              {lab.notes.length > 0 ? (
                <div style={{ display: "grid", gap: 6 }}>
                  {lab.notes.map((note) => (
                    <div key={note} className="note">
                      {note}
                    </div>
                  ))}
                </div>
              ) : null}

              {lab.error ? <div className="error-box">{lab.error}</div> : null}

              {lab.summary ? (
                <div style={{ display: "grid", gap: 6 }}>
                  <div className="section-title">{en.timeline.summary}</div>
                  <div className="response" style={{ maxHeight: 180 }}>
                    {lab.summary}
                  </div>
                </div>
              ) : null}

              <div style={{ display: "grid", gap: 6 }}>
                <div className="section-title">
                  <FileText size={12} />
                  {en.timeline.artifacts}
                </div>
                {lab.artifacts.length === 0 ? (
                  <div className="empty">{en.timeline.noArtifacts}</div>
                ) : (
                  lab.artifacts.map((artifact) => (
                    <a
                      key={artifact.file}
                      className="artifact"
                      href={artifactSrc(lab.id, artifact.file)}
                      target="_blank"
                      rel="noreferrer"
                      style={{ textDecoration: "none", color: "inherit" }}
                    >
                      {/\.(png|jpe?g|svg)$/i.test(artifact.file) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={artifactSrc(lab.id, artifact.file)}
                          alt={artifact.name}
                        />
                      ) : (
                        <span
                          style={{
                            width: 64,
                            height: 40,
                            display: "grid",
                            placeItems: "center",
                            border: "1px solid var(--border)",
                            borderRadius: 4,
                            background: "var(--surface-2)",
                          }}
                        >
                          <FileText size={14} />
                        </span>
                      )}
                      <span style={{ minWidth: 0 }}>
                        <div className="artifact-name">{artifact.name}</div>
                        <div className="artifact-meta mono">
                          {Math.round(artifact.bytes / 1024)} KB
                        </div>
                      </span>
                    </a>
                  ))
                )}
              </div>

              {lab.demo ? (
                <div className="pill" style={{ width: "fit-content" }}>
                  <CloudOff size={12} />
                  {en.demo.label}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
