"use client";

import { PlayCircle, X } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Lab } from "@/lib/lab/schema";

export function LabsDialog({
  open,
  labs,
  onOpenLab,
  onDemo,
  onClose,
}: {
  open: boolean;
  labs: Lab[];
  onOpenLab: (lab: Lab) => void;
  onDemo: () => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="dialog"
        style={{ width: "min(620px, 100%)" }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dialog-head">
          <h2>{en.labs.title}</h2>
          <span style={{ flex: 1 }} />
          <button type="button" className="icon-btn" onClick={onClose} title={en.report.close}>
            <X size={15} />
          </button>
        </div>
        <div className="dialog-body" style={{ display: "grid", gap: 6 }}>
          <button type="button" className="btn" onClick={onDemo} style={{ justifyContent: "flex-start" }}>
            <PlayCircle size={13} />
            {en.demo.start}
          </button>
          {labs.length === 0 ? (
            <div className="empty">{en.labs.empty}</div>
          ) : (
            labs.map((lab) => (
              <button
                key={lab.id}
                type="button"
                className="artifact"
                onClick={() => onOpenLab(lab)}
                style={{ width: "100%", textAlign: "left", cursor: "pointer" }}
              >
                <span
                  className="dot"
                  data-state={
                    lab.status === "deployed" || lab.status === "planned"
                      ? "ok"
                      : lab.status === "failed"
                        ? "err"
                        : lab.status === "running"
                          ? "run"
                          : "idle"
                  }
                />
                <span style={{ minWidth: 0, flex: 1 }}>
                  <div className="artifact-name" style={{ fontFamily: "var(--font)" }}>
                    {lab.title}
                  </div>
                  <div className="artifact-meta">
                    {en.labs.status[lab.status]} ·{" "}
                    {new Date(lab.updatedAt).toLocaleString()}
                    {lab.demo ? ` · ${en.demo.label}` : ""}
                  </div>
                </span>
                <span className="mono" style={{ fontSize: 10, color: "var(--muted)" }}>
                  {lab.id}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
