"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FlaskConical, Sparkles } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { useRuntimeConfig } from "@/lib/config/use-config";
import type { Lab, RunMode } from "@/lib/lab/schema";
import { labHref } from "@/lib/workspace/routes";
import { redirectToLoginIfUnauthorized } from "@/lib/workspace/session";

export function NewLabScreen() {
  const router = useRouter();
  const { modelLabel, modelTitle } = useRuntimeConfig();
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<RunMode>("plan");
  const [template, setTemplate] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    box.current?.focus();
  }, []);

  const generate = async () => {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const created = await fetch("/api/labs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt.trim(), mode }),
      });
      if (await redirectToLoginIfUnauthorized(created)) return;
      const data = await created.json().catch(() => ({}));
      if (!created.ok) throw new Error(data.error ?? en.errors.invalidInput);
      const lab = data.lab as Lab;

      const started = await fetch(`/api/labs/${lab.id}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      if (await redirectToLoginIfUnauthorized(started)) return;
      if (!started.ok) {
        const reason = await started.json().catch(() => ({}));
        router.push(labHref(lab.id));
        setError(reason.error ?? en.errors.generic);
        return;
      }
      setPrompt("");
      setTemplate(null);
      router.push(labHref(lab.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : en.errors.generic);
    } finally {
      setBusy(false);
    }
  };

  const openDemo = async () => {
    if (demoBusy) return;
    setDemoBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/demo", { method: "POST" });
      if (await redirectToLoginIfUnauthorized(response)) return;
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? en.errors.generic);
      router.push(labHref((data.lab as Lab).id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : en.errors.generic);
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <div className="ws-new">
      <span className="ws-new-badge" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
        <img src="/brand/mark.svg" alt="" className="brand-logo-img" width={52} height={52} />
      </span>
      <h1>{en.workspace.newLab.title}</h1>
      <p className="ws-new-sub">{en.workspace.newLab.subtitle}</p>

      <div className="ws-new-input">
        <textarea
          ref={box}
          className="ws-new-box"
          value={prompt}
          onChange={(event) => {
            setPrompt(event.target.value);
            setTemplate(null);
          }}
          placeholder={en.workspace.newLab.placeholder}
          aria-label={en.workspace.newLab.title}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              void generate();
            }
          }}
        />
      </div>

      <div className="ws-new-controls">
        <div className="ws-templates">
        {en.templates.map((item) => (
          <button
            key={item.id}
            type="button"
            className="ws-template"
            data-active={template === item.id}
            aria-pressed={template === item.id}
            onClick={() => {
              setPrompt(item.text);
              setTemplate(item.id);
              setError(null);
              box.current?.focus();
            }}
          >
            {item.name}
          </button>
        ))}
        </div>

        <div className="ws-new-actions">
          <span className="ws-segmented" role="group" aria-label={en.request.mode}>
          <button
            type="button"
            data-active={mode === "plan"}
            aria-pressed={mode === "plan"}
            disabled={busy}
            onClick={() => setMode("plan")}
          >
            {en.workspace.newLab.planOnly}
          </button>
          <button
            type="button"
            data-active={mode === "deploy"}
            aria-pressed={mode === "deploy"}
            disabled={busy}
            onClick={() => setMode("deploy")}
          >
            {en.workspace.newLab.deploy}
          </button>
          </span>
          <span className="ws-new-model" title={modelTitle}>
            {en.workspace.newLab.model}: {modelLabel}
          </span>
          <span className="ws-spacer" />
          <button
            type="button"
            className="ws-btn"
            data-variant="primary"
            disabled={!prompt.trim() || busy}
            onClick={() => void generate()}
          >
            <Sparkles size={14} />
            {busy ? en.request.running : en.workspace.newLab.generate}
          </button>
        </div>

        <div className="ws-new-footer">
          <span className="ws-new-hint">{en.workspace.newLab.hint}</span>
          <button
            type="button"
            className="ws-new-demo"
            disabled={demoBusy || busy}
            onClick={() => void openDemo()}
          >
            <FlaskConical size={12} />
            {demoBusy ? en.workspace.newLab.openingDemo : en.workspace.newLab.demo}
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" style={{ margin: 0, color: "var(--err)", fontSize: 12 }}>
          {error}
        </p>
      ) : null}

    </div>
  );
}
