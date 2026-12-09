"use client";

import { useChatScroll } from "./use-chat-scroll";
import { RunSummary } from "./RunSummary";
import { ToolCallCard } from "./ToolCallCard";
import { ConfigCard } from "./ConfigCard";
import { ProjectCard } from "./ProjectCard";
import { RunStepper } from "../overview/RunStepper";
import { en } from "@/lib/i18n/en";
import type { Lab, UiEvent } from "@/lib/lab/schema";
import { currentStage, runStages } from "@/lib/lab/stages";
import { preferredConfigurations } from "@/lib/lab/requirements";
import { latestRunCalls, latestRunEvents } from "@/lib/workspace/tools";
import { splitRequest } from "@/lib/workspace/change";
import { cleanTitle, dedupeConsecutiveLines } from "@/lib/lab/format";

export function ChatFeed({
  lab,
  events,
  running,
  cancel,
}: {
  lab: Lab;
  events: UiEvent[];
  running: boolean;
  cancel: () => Promise<void>;
}) {
  const { original, changes } = splitRequest(lab.prompt);
  const calls = latestRunCalls(events);
  const runEvents = latestRunEvents(events);
  const configurations = preferredConfigurations(lab);
  const stages = runStages({
    mode: lab.mode,
    status: lab.status,
    running,
    hasPlan: !running && Boolean(lab.plan),
    checks: lab.checks,
    events: runEvents,
  });
  const stage = currentStage(stages);
  // The bubble already shows the full request; repeating its cleaned title
  // above it ("Assignment 1" twice) only adds noise. A pasted heading repeated
  // verbatim is also collapsed for display.
  const displayOriginal = dedupeConsecutiveLines(original);
  const bubbleTitle = cleanTitle(displayOriginal || lab.title);
  const titleCore = bubbleTitle.replace(/…$/, "").toLowerCase();
  const showBubbleTitle = !displayOriginal.toLowerCase().includes(titleCore);
  const { scroller, atBottom, jumpToLatest } = useChatScroll([
    events.length,
    running,
    lab.summary,
    configurations.length,
    lab.artifacts.length,
  ]);

  return (
    <div className="ws-chat-feed" ref={scroller}>
      <div className="ws-chat-thread">
        <article className="ws-turn ws-turn-user">
          <span className="ws-turn-label">{en.workspace.chat.you}</span>
          <div className="ws-bubble ws-bubble-user">
            {showBubbleTitle ? <p className="ws-bubble-title">{bubbleTitle}</p> : null}
            <p className="ws-bubble-text">{displayOriginal}</p>
          </div>
        </article>

        {changes.map((change, index) => (
          <article className="ws-turn ws-turn-user" key={`${change}-${index}`}>
            <span className="ws-turn-label">{en.workspace.chat.you}</span>
            <div className="ws-bubble ws-bubble-user ws-bubble-change">{change}</div>
          </article>
        ))}

        {running ? (
          <article className="ws-turn">
            <span className="ws-turn-label">{en.workspace.chat.agent}</span>
            <RunStepper
              variant="detailed"
              stages={stages}
              current={stage}
              running={running}
              onCancel={cancel}
            />
          </article>
        ) : null}

        {calls.length > 0 ? (
          <article className="ws-turn">
            <span className="ws-turn-label">{en.workspace.chat.agent}</span>
            <details className="ws-tools" open={running}>
              <summary>
                {en.workspace.chat.toolCalls.replace("{count}", String(calls.length))}
              </summary>
              <div className="ws-tool-list">
                {calls.map((call) => (
                  <ToolCallCard key={call.id} call={call} />
                ))}
              </div>
            </details>
          </article>
        ) : null}

        {lab.summary ? (
          <article className="ws-turn">
            <span className="ws-turn-label">{en.workspace.chat.agent}</span>
            <RunSummary lab={lab} />
          </article>
        ) : !running && calls.length === 0 && lab.status === "draft" ? (
          <article className="ws-turn">
            <span className="ws-turn-label">{en.workspace.chat.agent}</span>
            <p className="ws-chat-empty">{en.workspace.chat.empty}</p>
          </article>
        ) : null}

        {!running && configurations.length > 0 ? (
          <article className="ws-turn">
            <span className="ws-turn-label">{en.workspace.chat.deliverables}</span>
            <ConfigCard configurations={configurations} />
            <ProjectCard />
          </article>
        ) : null}

        {lab.error ? (
          <article className="ws-turn">
            <span className="ws-turn-label">{en.workspace.chat.agent}</span>
            <div className="ws-bubble ws-bubble-error">{lab.error}</div>
          </article>
        ) : null}
      </div>

      {!atBottom ? (
        <button type="button" className="ws-jump" onClick={jumpToLatest}>
          {en.workspace.chat.jump}
        </button>
      ) : null}
    </div>
  );
}
