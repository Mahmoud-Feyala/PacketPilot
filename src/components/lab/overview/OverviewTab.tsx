"use client";

import { en } from "@/lib/i18n/en";
import { useLab } from "../lab-context";
import { appendRequestChange } from "@/lib/workspace/change";
import { ChatFeed } from "../chat/ChatFeed";
import { ChatComposer } from "../chat/ChatComposer";
import type { RunMode } from "@/lib/lab/schema";

/**
 * The lab opens as a conversation: the request, the agent's work, its notes
 * and the composer. Everything else (requirements, files, views) lives in the
 * Lab Context panel, so the transcript stays the primary surface.
 */
export function OverviewTab() {
  const { lab, events, running, cancel, run } = useLab();
  if (!lab) return null;

  const send = async (text: string, mode: RunMode) => {
    // A follow-up is a change on top of the original request, never a rewrite:
    // the history stays readable and the report can still show one request.
    const prompt = appendRequestChange(lab.prompt, text);
    await run(mode, prompt);
  };

  return (
    <div className="ws-chat">
      <ChatFeed lab={lab} events={events} running={running} cancel={cancel} />
      <ChatComposer lab={lab} running={running} onSend={send} onCancel={cancel} />
    </div>
  );
}
