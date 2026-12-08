"use client";

import { useEffect, useState } from "react";
import { Check, Circle, Loader2, Minus, X } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { RunStage, StageId, StageState } from "@/lib/lab/stages";
function StageIcon({ state }: { state: StageState }) {
  switch (state) {
    case "done":
      return <Check size={13} />;
    case "failed":
      return <X size={13} />;
    case "skipped":
      return <Minus size={13} />;
    case "active":
      return <Loader2 size={13} className="ws-spin" />;
    default:
      return <Circle size={9} />;
  }
}

export function RunStepper({
  stages,
  current,
  running,
  variant,
  onCancel,
}: {
  stages: RunStage[];
  current: StageId | null;
  running: boolean;
  variant: "compact" | "detailed";
  onCancel?: () => Promise<void> | void;
}) {
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!running) setCancelling(false);
  }, [running]);

  const cancel = async () => {
    if (!onCancel) return;
    setCancelling(true);
    try {
      await onCancel();
    } catch {
      setCancelling(false);
    }
  };

  if (variant === "compact") {
    return (
      <ol className="ws-stages ws-stages-compact" aria-label={en.workspace.stages.title}>
        {stages.map((stage) => (
          <li
            key={stage.id}
            data-state={stage.state}
            aria-label={`${en.workspace.stages[stage.id]}: ${en.workspace.stages.states[stage.state]}`}
          >
            <span className="ws-stage-mark">
              <StageIcon state={stage.state} />
            </span>
            <span>{en.workspace.stages[stage.id]}</span>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <section className="ws-run" aria-label={en.workspace.stages.title}>
      <ol className="ws-stages ws-stages-detailed">
        {stages.map((stage) => (
          <li key={stage.id} data-state={stage.state}>
            <span className="ws-stage-mark">
              <StageIcon state={stage.state} />
            </span>
            <span className="ws-stage-label">{en.workspace.stages[stage.id]}</span>
          </li>
        ))}
      </ol>

      <div className="ws-run-foot">
        <p className="ws-run-current" aria-live="polite">
          <span className="ws-dot" data-state={running ? "live" : "warn"} />
          {current
            ? en.workspace.stages.progress[current]
            : running
              ? en.activity.working
              : en.activity.ready}
        </p>
        {running && onCancel ? (
          <button
            type="button"
            className="ws-btn"
            data-size="sm"
            disabled={cancelling}
            onClick={() => void cancel()}
          >
            {cancelling ? en.workspace.stages.cancelling : en.workspace.stages.cancel}
          </button>
        ) : null}
      </div>
    </section>
  );
}
