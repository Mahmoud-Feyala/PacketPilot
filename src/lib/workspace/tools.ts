/**
 * Fold the raw event stream into the tool cards the chat shows.
 *
 * Events arrive as start/input/progress/ok/error with a shared call id, so a
 * card needs one entry, not four. Output text is kept only as evidence and is
 * always rendered collapsed.
 */

import type { UiEvent } from "@/lib/lab/schema";

export type ToolStatus = "running" | "ok" | "error";

/** The short tool name shown on a card: `packet-tracer_pt_deploy` -> `pt_deploy`. */
export function toolDisplayName(name: string): string {
  const marker = name.indexOf("_pt_");
  return marker >= 0 ? name.slice(marker + 1) : name;
}

export type ToolCall = {
  id: string;
  name: string;
  status: ToolStatus;
  at: number;
  input?: string;
  text?: string;
};

export function toolCalls(events: ReadonlyArray<UiEvent>): ToolCall[] {
  const calls = new Map<string, ToolCall>();

  for (const event of events) {
    if (
      event.type !== "tool.start" &&
      event.type !== "tool.input" &&
      event.type !== "tool.progress" &&
      event.type !== "tool.ok" &&
      event.type !== "tool.error"
    ) {
      continue;
    }
    const name = event.tool ?? "tool";
    const id = event.detail || `${name}-${event.seq}`;
    const call =
      calls.get(id) ??
      ({ id, name, status: "running", at: event.at } satisfies ToolCall);

    if (event.type === "tool.start") call.status = "running";
    if (event.type === "tool.input") call.input = event.text;
    if (event.type === "tool.progress" && !call.text) call.text = event.text;
    if (event.type === "tool.ok") {
      call.status = "ok";
      if (event.text) call.text = event.text;
    }
    if (event.type === "tool.error") {
      call.status = "error";
      if (event.text) call.text = event.text;
    }
    calls.set(id, call);
  }

  return [...calls.values()];
}

/** Events from the most recent run only; earlier runs must not drive the stepper. */
export function latestRunEvents(events: ReadonlyArray<UiEvent>): UiEvent[] {
  let start = 0;
  for (let index = events.length - 1; index >= 0; index -= 1) {
    if (events[index].type === "run.start") {
      start = index;
      break;
    }
  }
  return events.slice(start);
}

/** Tool calls from the most recent run only. */
export function latestRunCalls(events: ReadonlyArray<UiEvent>): ToolCall[] {
  return toolCalls(latestRunEvents(events));
}
