/**
 * The run log is a view of the saved event stream, not a second log.
 *
 * Severity comes from the event type alone. Message text can contain the word
 * "error" without being a failure (a configuration can print `% Invalid input`
 * while the tool call itself succeeded), so text is never parsed for severity.
 */

import type { UiEvent } from "@/lib/lab/schema";

export type RunLogSeverity = "ok" | "warn" | "err" | "info";

export type RunLogRow = {
  seq: number;
  at: number;
  type: UiEvent["type"];
  label: string;
  severity: RunLogSeverity;
  tool?: string;
  text?: string;
  detail?: string;
};

export function eventSeverity(event: UiEvent): RunLogSeverity {
  switch (event.type) {
    case "run.error":
    case "tool.error":
      return "err";
    case "run.cancelled":
      return "warn";
    case "run.ok":
    case "tool.ok":
      return "ok";
    default:
      return "info";
  }
}

function labelOf(event: UiEvent): string {
  if (event.tool) {
    return event.type === "tool.start" || event.type === "tool.input"
      ? event.tool
      : `${event.tool} · ${event.type.replace("tool.", "")}`;
  }
  return event.type.replace(/[._]/g, " ");
}

/** One row per event, newest last, with severity derived from the type. */
export function runLogRows(events: ReadonlyArray<UiEvent>): RunLogRow[] {
  return [...events]
    .sort((a, b) => a.seq - b.seq)
    .map((event) => ({
      seq: event.seq,
      at: event.at,
      type: event.type,
      label: labelOf(event),
      severity: eventSeverity(event),
      tool: event.tool,
      text: event.text,
      detail: event.detail,
    }));
}

/** Only the rows worth reading when something went wrong. */
export function problemRows(rows: ReadonlyArray<RunLogRow>): RunLogRow[] {
  return rows.filter((row) => row.severity === "err" || row.severity === "warn");
}

/** Plain text copy of the log, one row per line. */
export function runLogText(rows: ReadonlyArray<RunLogRow>): string {
  return rows
    .map((row) => {
      const time = new Date(row.at).toISOString().slice(11, 19);
      const detail = (row.text ?? row.detail ?? "").replace(/\s+/g, " ").trim();
      return `${String(row.seq).padStart(3, "0")}  ${time}  ${row.severity.padEnd(4)}  ${row.label}${detail ? `  ${detail}` : ""}`;
    })
    .join("\n");
}
