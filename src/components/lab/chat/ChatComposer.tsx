"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { ArrowUp, Square } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Lab, RunMode } from "@/lib/lab/schema";
import { useRuntimeConfig } from "@/lib/config/use-config";

export function ChatComposer({
  lab,
  running,
  onSend,
  onCancel,
}: {
  lab: Lab;
  running: boolean;
  onSend: (text: string, mode: RunMode) => Promise<void>;
  onCancel: () => Promise<void>;
}) {
  const { modelLabel, modelTitle } = useRuntimeConfig();
  const [text, setText] = useState("");
  const [mode, setMode] = useState<RunMode>(lab.mode);
  const [busy, setBusy] = useState(false);

  // A run can switch the lab between plan and deploy; keep the control honest.
  useEffect(() => {
    setMode(lab.mode);
  }, [lab.mode]);

  const send = async () => {
    const value = text.trim();
    if (!value || busy || running) return;
    setBusy(true);
    try {
      await onSend(value, mode);
      setText("");
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter") return;
    // Enter sends; Shift+Enter breaks the line unless ⌘/Ctrl is held too.
    if (event.shiftKey && !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    void send();
  };

  return (
    <div className="ws-composer-wrap">
      <div className="ws-composer" data-busy={busy ? "true" : "false"}>
        <textarea
          className="ws-composer-input"
          value={text}
          rows={1}
          placeholder={running ? en.workspace.chat.runningPlaceholder : en.workspace.chat.placeholder}
          aria-label={en.workspace.chat.placeholder}
          disabled={running}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
        />

        <div className="ws-composer-foot">
          <span className="ws-segmented" role="group" aria-label={en.request.mode}>
            <button
              type="button"
              data-active={mode === "plan"}
              aria-pressed={mode === "plan"}
              disabled={running || busy}
              onClick={() => setMode("plan")}
            >
              {en.workspace.newLab.planOnly}
            </button>
            <button
              type="button"
              data-active={mode === "deploy"}
              aria-pressed={mode === "deploy"}
              disabled={running || busy}
              onClick={() => setMode("deploy")}
            >
              {en.workspace.newLab.deploy}
            </button>
          </span>

          <span className="ws-spacer" />

          <span className="ws-composer-model" title={modelTitle}>
            {modelLabel}
          </span>

          {running ? (
            <button
              type="button"
              className="ws-send"
              data-variant="stop"
              aria-label={en.workspace.chat.stop}
              title={en.workspace.chat.stop}
              onClick={() => void onCancel()}
            >
              <Square size={13} />
            </button>
          ) : (
            <button
              type="button"
              className="ws-send"
              aria-label={en.workspace.chat.send}
              title={en.workspace.chat.send}
              disabled={!text.trim() || busy}
              onClick={() => void send()}
            >
              <ArrowUp size={15} />
            </button>
          )}
        </div>
      </div>

      <p className="ws-composer-note">{en.workspace.chat.note}</p>
    </div>
  );
}
