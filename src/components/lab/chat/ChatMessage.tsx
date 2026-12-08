"use client";

import { MarkdownLite } from "@/components/workspace/MarkdownLite";

export function ChatMessage({ text }: { text: string }) {
  return (
    <article className="ws-turn">
      <span className="ws-turn-label">PacketPilot</span>
      <div className="ws-bubble ws-bubble-agent">
        <MarkdownLite text={text} />
      </div>
    </article>
  );
}
