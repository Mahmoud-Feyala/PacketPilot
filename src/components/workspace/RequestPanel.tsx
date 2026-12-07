"use client";

import { ArrowUpRight, Square } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Lab, RunMode, UiEvent } from "@/lib/lab/schema";

export function RequestPanel({
  prompt,
  onPrompt,
  mode,
  onMode,
  onRun,
  onCancel,
  running,
  lab,
  events,
  onPickTemplate,
}: {
  prompt: string;
  onPrompt: (value: string) => void;
  mode: RunMode;
  onMode: (mode: RunMode) => void;
  onRun: () => void;
  onCancel: () => void;
  running: boolean;
  lab: Lab | null;
  events: UiEvent[];
  onPickTemplate: (text: string) => void;
}) {
  const runStart = [...events]
    .map((event, index) => ({ event, index }))
    .filter((item) => item.event.type === "run.start")
    .at(-1)?.index;
  const current = runStart === undefined ? events : events.slice(runStart + 1);
  const streamed = current
    .filter((event) => event.type === "text")
    .map((event) => event.text ?? "")
    .join("")
    .trim();
  const toolOk = current.filter((event) => event.type === "tool.ok").length;
  const toolFailed = current.filter((event) => event.type === "tool.error").length;
  const text = running ? streamed : streamed || lab?.summary || "";
  const canRun = prompt.trim().length >= 8 && !running;

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{en.request.title}</h2>
        <span className="spacer" />
        {running ? (
          <span className="pill">
            <span className="dot" data-state="run" />
            {en.request.running}
            {toolOk + toolFailed > 0 ? ` · ${toolOk}/${toolOk + toolFailed}` : ""}
          </span>
        ) : lab ? (
          <span className="hint mono">{en.labs.status[lab.status]}</span>
        ) : null}
      </div>

      <div className="panel-body scroll">
        <div className="request">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="label">{en.request.mode}</span>
            <div className="seg">
              <button
                type="button"
                data-active={mode === "plan" ? "true" : "false"}
                onClick={() => onMode("plan")}
              >
                {en.request.planOnly}
              </button>
              <button
                type="button"
                data-active={mode === "deploy" ? "true" : "false"}
                onClick={() => onMode("deploy")}
              >
                {en.request.deploy}
              </button>
            </div>
          </div>

          <p className="hint" style={{ margin: 0 }}>
            {mode === "plan" ? en.request.planOnlyHint : en.request.deployHint}
          </p>

          <textarea
            className="textarea"
            value={prompt}
            placeholder={en.request.placeholder}
            onChange={(event) => onPrompt(event.target.value)}
            spellCheck={false}
            aria-label={en.request.title}
          />

          <div className="templates">
            {en.templates.map((template) => (
              <button
                key={template.id}
                type="button"
                className="chip"
                onClick={() => onPickTemplate(template.text)}
              >
                {template.name}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onRun}
              disabled={!canRun}
              style={{ flex: 1 }}
            >
              <ArrowUpRight size={13} />
              {mode === "plan" ? en.request.generate : en.request.deploy}
            </button>
            {running ? (
              <button type="button" className="btn" onClick={onCancel}>
                <Square size={11} />
                {en.request.cancel}
              </button>
            ) : null}
          </div>

          {text ? (
            <div style={{ display: "grid", gap: 6 }}>
              <span className="label">
                {running ? en.request.running : en.timeline.summary}
              </span>
              <div className="response">{text}</div>
            </div>
          ) : (
            <div className="empty">{en.request.empty}</div>
          )}

          {lab?.notes.length ? (
            <div style={{ display: "grid", gap: 6 }}>
              {lab.notes.map((note) => (
                <div key={note} className="note">
                  {note}
                </div>
              ))}
            </div>
          ) : null}

          {lab?.error ? <div className="error-box">{lab.error}</div> : null}
        </div>
      </div>
    </section>
  );
}
