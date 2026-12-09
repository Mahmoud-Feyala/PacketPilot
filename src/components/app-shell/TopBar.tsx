"use client";

import { useEffect, useState } from "react";
import { Moon, PanelRight, ScrollText, Sun } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Lab } from "@/lib/lab/schema";
import { assessLab } from "@/lib/lab/requirements";
import { LAB_HEALTH_LABEL, type LabHealth } from "@/lib/lab/status";
import { cleanTitle } from "@/lib/lab/format";
import { ConnectionChip } from "./ConnectionChip";
import { ExportMenu } from "./ExportMenu";

function useTheme() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
  }, []);
  const toggle = () => {
    const root = document.documentElement;
    const next = root.dataset.theme === "light" ? "dark" : "light";
    root.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem("packetpilot-theme", next);
    } catch {
      // storage unavailable
    }
  };
  return { theme, toggle };
}

function StatusChip({ lab }: { lab: Lab }) {
  if (lab.status === "running") {
    return (
      <span className="ws-chip ws-status-chip" data-health="idle">
        <span className="ws-dot" data-state="live" />
        <span>{en.labs.status.running}</span>
      </span>
    );
  }
  if (lab.status === "draft") {
    return (
      <span className="ws-chip ws-status-chip" data-health="idle">
        <span className="ws-dot" data-state="idle" />
        <span>{en.labs.status.draft}</span>
      </span>
    );
  }
  const health: LabHealth = assessLab(lab).health;
  return (
    <span className="ws-chip ws-status-chip" data-health={health} title={LAB_HEALTH_LABEL[health]}>
      <span
        className="ws-dot"
        data-state={health === "verified" ? "ok" : health === "failed" ? "err" : "warn"}
      />
      <span>{LAB_HEALTH_LABEL[health]}</span>
    </span>
  );
}

export function TopBar({
  lab,
  onRename,
  onRefresh,
  contextOpen = false,
  onToggleContext,
  logOpen = false,
  onToggleLog,
}: {
  lab?: Lab | null;
  onRename?: (title: string) => Promise<void> | void;
  onRefresh?: () => Promise<void> | void;
  contextOpen?: boolean;
  onToggleContext?: () => void;
  logOpen?: boolean;
  onToggleLog?: () => void;
}) {
  const { theme, toggle } = useTheme();
  const [title, setTitle] = useState(lab?.title ?? "");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    setTitle(lab?.title ?? "");
  }, [lab?.id, lab?.title]);

  const commit = () => {
    setEditing(false);
    const value = title.trim();
    if (!lab || !value || value === lab.title) {
      setTitle(lab?.title ?? "");
      return;
    }
    void onRename?.(value);
  };

  return (
    <header className="ws-topbar">
      {lab ? (
        editing ? (
          <input
            className="ws-title-input"
            value={title}
            autoFocus
            aria-label={en.workspace.nav.renameTitle}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") commit();
              if (event.key === "Escape") {
                setTitle(lab.title);
                setEditing(false);
              }
            }}
          />
        ) : (
          <button
            type="button"
            className="ws-topbar-title"
            title={en.workspace.nav.renameTitle}
            style={{ border: 0, background: "transparent", color: "inherit", font: "inherit", padding: 0, textAlign: "left", cursor: "text" }}
            onClick={() => setEditing(true)}
          >
            {cleanTitle(lab.prompt || lab.title)}
          </button>
        )
      ) : null}

      {lab ? <StatusChip lab={lab} /> : null}

      <span className="ws-spacer" />

      {onToggleLog ? (
        <button
          type="button"
          className="ws-icon-btn"
          aria-pressed={logOpen}
          data-active={logOpen ? "true" : "false"}
          aria-label={en.workspace.runLog.open}
          title={en.workspace.runLog.open}
          onClick={onToggleLog}
        >
          <ScrollText size={15} />
        </button>
      ) : null}

      {onToggleContext ? (
        <button
          type="button"
          className="ws-icon-btn"
          aria-pressed={contextOpen}
          data-active={contextOpen ? "true" : "false"}
          aria-label={contextOpen ? en.workspace.context.hide : en.workspace.context.show}
          title={contextOpen ? en.workspace.context.hide : en.workspace.context.show}
          onClick={onToggleContext}
        >
          <PanelRight size={15} />
        </button>
      ) : null}

      <ConnectionChip />

      <button
        type="button"
        className="ws-icon-btn"
        onClick={toggle}
        aria-label={theme === "light" ? en.topbar.switchToDark : en.topbar.switchToLight}
        title={theme === "light" ? en.topbar.switchToDark : en.topbar.switchToLight}
      >
        {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
      </button>

      <ExportMenu lab={lab ?? null} onRefresh={onRefresh} disabled={!lab} />
    </header>
  );
}
