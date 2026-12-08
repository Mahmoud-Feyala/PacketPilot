"use client";

import { Check, ChevronRight, Loader2, Wrench, X } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { toolDisplayName, type ToolCall } from "@/lib/workspace/tools";

export function ToolCallCard({ call }: { call: ToolCall }) {
  const stateLabel =
    call.status === "ok"
      ? en.workspace.chat.toolOk
      : call.status === "error"
        ? en.workspace.chat.toolError
        : en.workspace.chat.toolRunning;

  return (
    <details className="ws-tool" data-state={call.status}>
      <summary>
        <ChevronRight size={13} className="ws-tool-chevron" />
        <Wrench size={13} className="ws-tool-icon" />
        <code title={call.name}>{toolDisplayName(call.name)}</code>
        <span className="ws-tool-state">
          {call.status === "ok" ? (
            <Check size={12} />
          ) : call.status === "error" ? (
            <X size={12} />
          ) : (
            <Loader2 size={12} className="ws-spin" />
          )}
          {stateLabel}
        </span>
      </summary>
      <div className="ws-tool-body">
        {call.input ? (
          <>
            <span className="ws-tool-label">{en.workspace.chat.toolInput}</span>
            <pre>{call.input}</pre>
          </>
        ) : null}
        {call.text ? (
          <>
            <span className="ws-tool-label">{en.workspace.chat.toolOutput}</span>
            <pre>{call.text}</pre>
          </>
        ) : !call.input ? (
          <span className="ws-tool-label">{en.workspace.chat.toolNoOutput}</span>
        ) : null}
      </div>
    </details>
  );
}
