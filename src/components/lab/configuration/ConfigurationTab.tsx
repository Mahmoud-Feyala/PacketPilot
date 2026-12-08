"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { useLab } from "../lab-context";
import { filterConfiguration, preferredConfigurations } from "@/lib/lab/requirements";
import { toast } from "@/lib/workspace/toast";

export function ConfigurationTab() {
  const { lab } = useLab();
  const configurations = lab ? preferredConfigurations(lab) : [];
  const [selected, setSelected] = useState<string | null>(null);
  if (!lab) return null;

  if (configurations.length === 0) {
    return (
      <div className="ws-content">
        <div className="ws-empty">
          <strong>{en.workspace.states.noConfiguration}</strong>
          <span>{en.workspace.states.noPlanBody}</span>
        </div>
      </div>
    );
  }

  const current =
    configurations.find((configuration) => configuration.device === selected) ??
    configurations[0];
  const text =
    current.source === "running" ? filterConfiguration(current.text) : current.text.trim();

  return (
    <div className="ws-content">
      <div className="ws-config">
        <div className="ws-config-list" role="tablist" aria-label={en.workspace.tabs.configuration}>
          {configurations.map((configuration) => (
            <button
              key={configuration.device}
              type="button"
              role="tab"
              aria-selected={configuration.device === current.device}
              data-active={configuration.device === current.device}
              onClick={() => setSelected(configuration.device)}
            >
              <span>{configuration.device}</span>
              <span style={{ color: "var(--muted)", fontSize: 11 }}>
                {configuration.source === "running" ? en.report.readBack : en.report.reference}
              </span>
            </button>
          ))}
        </div>

        <div className="ws-config-panel">
          <div className="ws-config-head">
            <strong>{current.device}</strong>
            <span style={{ color: "var(--muted)", fontSize: 12 }}>
              {current.source === "running" ? en.report.readBack : en.report.reference}
            </span>
            <span className="ws-spacer" />
            <button
              type="button"
              className="ws-btn"
              data-size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(text);
                toast(`${current.device} ${en.report.copy.toLowerCase()}`);
              }}
            >
              <Copy size={13} />
              {en.report.copy}
            </button>
          </div>
          <pre className="ws-code">{text}</pre>
        </div>
      </div>
    </div>
  );
}
