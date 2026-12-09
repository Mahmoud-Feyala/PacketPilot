"use client";

import { useMemo, useState } from "react";
import { Copy, Download } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { DeviceConfiguration } from "@/lib/lab/schema";
import { useLab } from "../lab-context";
import { configurationText, downloadText } from "@/lib/workspace/files";
import { lineDiff } from "@/lib/workspace/diff";
import { countConfigLines, highlightIos } from "@/lib/workspace/highlight";
import { toast } from "@/lib/workspace/toast";

type ViewId = "reference" | "readback" | "diff";

type Group = {
  device: string;
  reference?: DeviceConfiguration;
  readback?: DeviceConfiguration;
};

function TermBar({ name, meta }: { name: string; meta: string }) {
  return (
    <div className="ws-term-bar">
      <span className="ws-term-dot" data-tone="red" aria-hidden />
      <span className="ws-term-dot" data-tone="amber" aria-hidden />
      <span className="ws-term-dot" data-tone="green" aria-hidden />
      <span className="ws-term-name">{name}</span>
      <span className="ws-term-meta">{meta}</span>
    </div>
  );
}

/**
 * Three labels, never "Applied": the reference the agent generated, the
 * running configuration the device printed back, and the diff between them.
 * A view only exists when the saved data supports it.
 */
export function ConfigurationTab() {
  const { lab } = useLab();
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<ViewId | null>(null);
  const [expanded, setExpanded] = useState(false);

  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, Group>();
    for (const configuration of lab?.configurations ?? []) {
      const group = map.get(configuration.device) ?? { device: configuration.device };
      if (configuration.source === "running") group.readback = configuration;
      else group.reference = configuration;
      map.set(configuration.device, group);
    }
    return [...map.values()];
  }, [lab?.configurations]);

  if (!lab) return null;

  if (groups.length === 0) {
    return (
      <div className="ws-content">
        <div className="ws-empty">
          <strong>{en.workspace.states.noConfiguration}</strong>
          <span>{en.workspace.states.noPlanBody}</span>
        </div>
      </div>
    );
  }

  const current = groups.find((group) => group.device === selected) ?? groups[0];
  const available: ViewId[] = [
    ...(current.reference ? (["reference"] as const) : []),
    ...(current.readback ? (["readback"] as const) : []),
    ...(current.reference && current.readback ? (["diff"] as const) : []),
  ];
  const active: ViewId = view && available.includes(view) ? view : available[0];

  const referenceText = current.reference ? configurationText(current.reference) : "";
  const readbackText = current.readback ? configurationText(current.readback) : "";
  const diff = current.reference && current.readback ? lineDiff(referenceText, readbackText) : null;
  const text = active === "reference" ? referenceText : active === "readback" ? readbackText : "";

  const model = lab.plan?.devices.find((device) => device.name === current.device)?.model;

  const copy = () => {
    const payload = active === "diff" ? (diff?.rows.map((row) => `${row.kind === "add" ? "+" : row.kind === "remove" ? "-" : " "} ${row.text}`).join("\n") ?? "") : text;
    void navigator.clipboard?.writeText(payload);
    toast(`${current.device} ${en.report.copy.toLowerCase()}`);
  };

  const download = () => {
    const payload = active === "diff" ? (diff?.rows.map((row) => `${row.kind === "add" ? "+" : row.kind === "remove" ? "-" : " "} ${row.text}`).join("\n") ?? "") : text;
    downloadText(`${current.device}-${active}.txt`, payload, "text/plain;charset=utf-8");
  };

  return (
    <div className="ws-content">
      <div className="ws-config">
        <div className="ws-config-list" role="tablist" aria-label={en.workspace.tabs.configuration}>
          {groups.map((group) => (
            <button
              key={group.device}
              type="button"
              role="tab"
              aria-selected={group.device === current.device}
              data-active={group.device === current.device}
              onClick={() => {
                setSelected(group.device);
                setExpanded(false);
              }}
            >
              <span className="ws-config-device">{group.device}</span>
              <span className="ws-config-badges">
                {group.reference ? <span className="ws-config-badge">{en.report.reference}</span> : null}
                {group.readback ? <span className="ws-config-badge" data-source="running">{en.report.readBack}</span> : null}
              </span>
            </button>
          ))}
        </div>

        <div className="ws-config-panel">
          <div className="ws-config-head">
            <strong>{current.device}</strong>
            {model ? <span className="ws-config-model">{model}</span> : null}
            <span className="ws-spacer" />

            <span className="ws-segmented" role="group" aria-label={en.workspace.tabs.configuration}>
              {available.map((option) => (
                <button
                  key={option}
                  type="button"
                  data-active={option === active}
                  aria-pressed={option === active}
                  onClick={() => setView(option)}
                >
                  {option === "reference"
                    ? en.report.reference
                    : option === "readback"
                      ? en.report.readBack
                      : "Diff"}
                </button>
              ))}
            </span>

            <button type="button" className="ws-btn" data-size="sm" onClick={copy}>
              <Copy size={13} />
              {en.report.copy}
            </button>
            <button type="button" className="ws-btn" data-size="sm" onClick={download}>
              <Download size={13} />
              {en.report.download}
            </button>
          </div>

          {active === "diff" && diff ? (
            <>
              <p className="ws-config-diff-summary">
                {diff.identical
                  ? en.workspace.configuration.matches
                  : en.workspace.configuration.differs.replace("{count}", String(diff.added + diff.removed))}
              </p>
              <div className="ws-term">
                <TermBar name={`${current.device} · diff`} meta={`+${diff.added} −${diff.removed}`} />
                <pre className="ws-code ws-diff">
                  {diff.rows.map((row, index) => (
                    <span key={index} data-kind={row.kind}>
                      {row.kind === "add" ? "+ " : row.kind === "remove" ? "- " : "  "}
                      {row.text}
                      {"\n"}
                    </span>
                  ))}
                </pre>
              </div>
            </>
          ) : (
            <>
              {active === "readback" && !current.readback ? (
                <p className="ws-config-diff-summary">{en.workspace.configuration.noReadBack}</p>
              ) : null}
              <div className="ws-term">
                <TermBar
                  name={`${current.device}:${active === "readback" ? "running-config" : "reference"}`}
                  meta={en.workspace.configuration.lines.replace(
                    "{count}",
                    String(countConfigLines(text)),
                  )}
                />
                <pre className="ws-code" data-expanded={expanded ? "true" : "false"}>
                  {highlightIos(text).map((tokens, index) => (
                    <span className="ws-code-line" key={index}>
                      {tokens.map((token, tokenIndex) => (
                        <span className={`ws-token ws-token-${token.kind}`} key={tokenIndex}>
                          {token.text}
                        </span>
                      ))}
                      {"\n"}
                    </span>
                  ))}
                </pre>
              </div>
              <button
                type="button"
                className="ws-btn"
                data-size="sm"
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? en.workspace.configuration.showLess : en.workspace.configuration.showFull}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
