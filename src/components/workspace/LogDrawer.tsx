"use client";

import { useEffect, useRef } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { UiEvent } from "@/lib/lab/schema";

function time(at: number): string {
  return new Date(at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

const LABELS: Record<UiEvent["type"], string> = {
  "run.start": "run",
  "run.ok": "done",
  "run.error": "error",
  "run.cancelled": "stop",
  text: "text",
  "tool.start": "call",
  "tool.input": en.activity.input,
  "tool.progress": en.activity.progress,
  "tool.ok": "ok",
  "tool.error": "fail",
  "lab.update": en.log.updated,
  log: "note",
};

export function LogDrawer({
  events,
  open,
  onToggle,
}: {
  events: UiEvent[];
  open: boolean;
  onToggle: () => void;
}) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: "end" });
  }, [events.length, open]);

  const shown = events.filter((event) => event.type !== "text").slice(-200);

  return (
    <div className="logbar">
      <div className="logbar-head">
        <span className="title">{en.log.title}</span>
        <span className="hint mono">{events.length}</span>
        <span className="spacer" style={{ flex: 1 }} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={onToggle}>
          {open ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          {open ? en.log.hide : en.log.show}
        </button>
      </div>
      {open ? (
        <div className="logbar-body">
          {shown.length === 0 ? (
            <div className="empty">{en.log.empty}</div>
          ) : (
            shown.map((event) => (
              <div className="logline" data-type={event.type} key={event.seq}>
                <span className="dim">{event.seq.toString().padStart(3, "0")}</span>
                <span className="dim">{time(event.at)}</span>
                <span>
                  {LABELS[event.type]}
                  {event.tool ? ` ${event.tool.replace("packet-tracer_", "")}` : ""}
                </span>
                <span title={event.text}>{event.text ?? ""}</span>
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>
      ) : null}
    </div>
  );
}
