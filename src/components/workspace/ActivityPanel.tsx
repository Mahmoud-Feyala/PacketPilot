"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity as ActivityIcon,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import { en } from "@/lib/i18n/en";
import { artifactSrc } from "@/lib/lab/url";
import type { Lab, UiEvent } from "@/lib/lab/schema";
import type { ConnectionState } from "./TopBar";

type RowStatus = "ok" | "err" | "run";

type Row = {
  key: string;
  at: number;
  label: string;
  status: RowStatus;
  detail?: string;
  input?: string;
  progress?: string;
  tool?: string;
};

const TOOL_LABELS: Record<string, string> = {
  bridge_status: en.activity.tools.bridge,
  list_devices: en.activity.tools.listDevices,
  get_device_details: en.activity.tools.deviceDetails,
  plan_topology: en.activity.tools.planTopology,
  validate_plan: en.activity.tools.validatePlan,
  explain_plan: en.activity.tools.explainPlan,
  full_build: en.activity.tools.fullBuild,
  live_deploy: en.activity.tools.deploy,
  query_topology: en.activity.tools.queryTopology,
  export_topology: en.activity.tools.exportTopology,
  verify_connectivity: en.activity.tools.verify,
  health_check: en.activity.tools.health,
  read_routes: en.activity.tools.readRoutes,
  read_vlans: en.activity.tools.readVlans,
  read_dhcp_leases: en.activity.tools.readDhcp,
  read_device_panel: en.activity.tools.readPanel,
  screenshot: en.activity.tools.screenshot,
  generate_configs: en.activity.tools.generateConfigs,
  host_command: en.activity.tools.hostCommand,
  save_project: en.activity.tools.saveProject,
  fast_forward: en.activity.tools.fastForward,
  cli: en.activity.tools.cli,
};

function bareToolName(name?: string): string {
  return (name ?? "")
    .replace(/^packet-tracer_/, "")
    .replace(/^pt_/, "");
}

function toolLabel(name?: string): string {
  const bare = bareToolName(name);
  return TOOL_LABELS[bare] ?? (bare.replace(/_/g, " ").trim() || en.activity.tool);
}

function clock(at: number): string {
  return new Date(at).toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function buildRows(events: UiEvent[]): Row[] {
  const rows: Row[] = [];
  const open = new Map<string, number>();

  for (const event of events) {
    if (event.type === "tool.start" && event.detail) {
      open.set(event.detail, rows.length);
      rows.push({
        key: event.detail,
        at: event.at,
        label: toolLabel(event.tool),
        status: "run",
        tool: event.tool,
      });
      continue;
    }
    if (event.type === "tool.input" && event.detail) {
      const index = open.get(event.detail);
      if (index !== undefined) {
        rows[index] = { ...rows[index], input: event.text, at: event.at };
      }
      continue;
    }
    if (event.type === "tool.progress" && event.detail) {
      const index = open.get(event.detail);
      if (index !== undefined) {
        rows[index] = { ...rows[index], progress: event.text, at: event.at };
      }
      continue;
    }
    if (
      (event.type === "tool.ok" || event.type === "tool.error") &&
      event.detail
    ) {
      const index = open.get(event.detail);
      const status: RowStatus = event.type === "tool.ok" ? "ok" : "err";
      const label =
        bareToolName(event.tool) === "bridge_status"
          ? status === "ok"
            ? en.activity.tools.bridgeConnected
            : en.activity.tools.bridgeFailed
          : toolLabel(event.tool);
      if (index !== undefined) {
        rows[index] = {
          ...rows[index],
          status,
          label,
          detail: event.text,
          at: event.at,
        };
        open.delete(event.detail);
      } else {
        rows.push({
          key: `${event.detail}-${event.seq}`,
          at: event.at,
          status,
          label,
          detail: event.text,
          tool: event.tool,
        });
      }
      continue;
    }
    if (event.type === "run.start") {
      rows.push({
        key: `run-start-${event.seq}`,
        at: event.at,
        label: en.activity.runStarted,
        status: "ok",
      });
      continue;
    }
    if (event.type === "run.ok") {
      rows.push({
        key: `run-ok-${event.seq}`,
        at: event.at,
        label: en.activity.runFinished,
        status: "ok",
      });
      continue;
    }
    if (event.type === "run.error") {
      rows.push({
        key: `run-error-${event.seq}`,
        at: event.at,
        label: en.activity.runFailed,
        status: "err",
        detail: event.text,
      });
      continue;
    }
    if (event.type === "run.cancelled") {
      rows.push({
        key: `run-cancel-${event.seq}`,
        at: event.at,
        label: en.activity.runCancelled,
        status: "err",
      });
      continue;
    }
    if (event.type === "log" && event.text) {
      rows.push({
        key: `log-${event.seq}`,
        at: event.at,
        label: event.text,
        status: "ok",
      });
    }
  }

  return rows;
}

function parseBridge(text?: string) {
  if (!text) return { http: false, file: false, url: null as string | null };
  return {
    http: /connected/i.test(text) && /http/i.test(text),
    file: /file-bridge/i.test(text),
    url: text.match(/https?:\/\/[^\s)]+/i)?.[0] ?? null,
  };
}

function StatusIcon({ status }: { status: RowStatus }) {
  if (status === "run") return <Loader2 size={11} className="btn-spin" />;
  if (status === "err") return <X size={11} strokeWidth={2.4} />;
  return <Check size={11} strokeWidth={2.4} />;
}

export function ActivityPanel({
  lab,
  events,
  running,
  opencode,
  packetTracer,
  bridgeText,
  checking,
  onCheck,
  onExport,
  onPktExport,
  exporting,
  reportLoading,
}: {
  lab: Lab | null;
  events: UiEvent[];
  running: boolean;
  opencode: ConnectionState;
  packetTracer: ConnectionState;
  bridgeText?: string;
  checking: boolean;
  onCheck: () => void;
  onExport: () => void;
  onPktExport: () => void;
  exporting: boolean;
  reportLoading: boolean;
}) {
  const [filter, setFilter] = useState<"all" | "problems">("all");
  const [copied, setCopied] = useState(false);
  const feedRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => buildRows(events), [events]);
  const shown = filter === "problems" ? rows.filter((row) => row.status === "err") : rows;
  const pending = rows.find((row) => row.status === "run");
  const last = events.at(-1);
  const liveLabel = running
    ? pending
      ? `${en.activity.calling} ${pending.label}`
      : last?.type === "text"
        ? en.activity.thinking
        : en.activity.working
    : null;

  const bridge = parseBridge(bridgeText ?? lab?.checks.bridge?.text);
  const bridgeChecked = Boolean(bridgeText) || Boolean(lab?.checks.bridge);
  const agentOk = opencode.status === "ok";

  useEffect(() => {
    const feed = feedRef.current;
    if (feed) feed.scrollTop = feed.scrollHeight;
  }, [rows.length, running]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1_600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyLog = async () => {
    const text = shown
      .map((row) => `${clock(row.at)}  ${row.label}${row.detail ? ` — ${row.detail}` : ""}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="studio-activity">
      <div className="activity-agent">
        <span className="activity-agent-dot" data-state={agentOk ? "ok" : opencode.status === "error" ? "err" : "warn"} />
        <div>
          <strong>
            {agentOk
              ? en.activity.connectedAgent
              : opencode.status === "error"
                ? en.activity.agentOffline
                : en.activity.agentChecking}
          </strong>
          <small>
            {running
              ? en.activity.driving
              : agentOk
                ? en.activity.ready
                : opencode.status === "error"
                  ? opencode.detail
                  : en.activity.agentHint}
          </small>
        </div>
      </div>
      <p className="activity-note">{en.activity.keepWorking}</p>

      <div className="activity-bridges">
        <div className="activity-bridge">
          <span>{en.activity.httpBridge}</span>
          <strong data-state={bridge.http ? "ok" : bridgeChecked ? "err" : "idle"}>
            {bridge.http
              ? bridge.url
                ? `${bridge.url.replace(/^https?:\/\//, "")} · ${en.activity.live}`
                : en.activity.live
              : bridgeChecked
                ? en.activity.offline
                : packetTracer.status === "ok"
                  ? en.activity.live
                  : en.activity.notChecked}
          </strong>
        </div>
        <div className="activity-bridge">
          <span>{en.activity.fileBridge}</span>
          <strong data-state={bridge.file ? "ok" : bridgeChecked ? "err" : "idle"}>
            {bridge.file
              ? en.activity.active
              : bridgeChecked
                ? en.activity.offline
                : packetTracer.status === "ok"
                  ? en.activity.active
                  : en.activity.notChecked}
          </strong>
        </div>
        <div className="activity-bridge">
          <span>{en.activity.toolsLabel}</span>
          <strong data-state={agentOk ? "ok" : "idle"}>
            {agentOk ? en.activity.readyShort : en.activity.offline}
          </strong>
        </div>
        <div className="activity-bridge">
          <span>{en.activity.statusLabel}</span>
          <strong data-state={lab?.status === "failed" ? "err" : lab?.status === "running" ? "warn" : lab ? "ok" : "idle"}>
            {lab ? en.labs.status[lab.status] : en.activity.noLab}
          </strong>
        </div>
      </div>

      <div className="activity-toolbar">
        <div className="activity-filter">
          <button type="button" data-active={filter === "all"} onClick={() => setFilter("all")}>
            {en.activity.everything}
          </button>
          <button type="button" data-active={filter === "problems"} onClick={() => setFilter("problems")}>
            {en.activity.problems}
          </button>
        </div>
        <span className="spacer" />
        {!bridgeChecked ? (
          <button
            type="button"
            className="activity-icon-btn"
            title={en.activity.checkBridge}
            onClick={onCheck}
            disabled={checking}
          >
            <RefreshCw size={12} className={checking ? "btn-spin" : undefined} />
          </button>
        ) : null}
        <button
          type="button"
          className="activity-icon-btn"
          title={en.activity.copyLog}
          onClick={() => void copyLog()}
          disabled={shown.length === 0}
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
        </button>
      </div>

      <div className="activity-feed" ref={feedRef}>
        {shown.length === 0 ? (
          <div className="activity-empty">
            <ActivityIcon size={18} />
            <span>{filter === "problems" ? en.activity.noProblems : en.activity.empty}</span>
          </div>
        ) : (
          shown.map((row) => (
            <details className="activity-row" data-status={row.status} key={row.key}>
              <summary>
                <span className="activity-time">{clock(row.at)}</span>
                <span className="activity-state">
                  <StatusIcon status={row.status} />
                </span>
                <span className="activity-label">{row.label}</span>
              </summary>
              {row.input ? (
                <div className="activity-detail">
                  <strong>{en.activity.input}</strong>
                  <pre>{row.input}</pre>
                </div>
              ) : null}
              {row.progress ? (
                <div className="activity-detail">
                  <strong>{en.activity.progress}</strong>
                  <pre>{row.progress}</pre>
                </div>
              ) : null}
              {row.detail ? <pre className="activity-detail">{row.detail}</pre> : null}
            </details>
          ))
        )}
        {liveLabel && !pending ? (
          <div className="activity-live">
            <Loader2 size={11} className="btn-spin" />
            <span>{liveLabel}</span>
          </div>
        ) : null}
      </div>

      {lab?.configurations.length ? (
        <div className="activity-configs">
          <div className="activity-files-head">
            <span>{en.activity.configurations}</span>
            <span className="mono">{lab.configurations.length}</span>
          </div>
          {lab.configurations.map((configuration) => (
            <details className="activity-config" key={`${configuration.source}-${configuration.device}`}>
              <summary>
                <strong>{configuration.device}</strong>
                <span>{configuration.source === "running" ? en.report.appliedConfiguration : en.report.generatedConfiguration}</span>
              </summary>
              <pre>{configuration.text}</pre>
            </details>
          ))}
        </div>
      ) : null}

      {lab?.artifacts.length ? (
        <div className="activity-files">
          <div className="activity-files-head">
            <span>{en.activity.files}</span>
            <span className="mono">{lab.artifacts.length}</span>
          </div>
          {lab.artifacts.slice(0, 4).map((artifact) => (
            <a
              className="activity-file"
              key={artifact.file}
              href={artifactSrc(lab.id, artifact.file)}
              target="_blank"
              rel="noreferrer"
            >
              <FileText size={13} />
              <span>
                <strong>{artifact.name}</strong>
                <small>{Math.max(1, Math.round(artifact.bytes / 1024))} KB · {en.activity.savedToDisk}</small>
              </span>
              <Download size={12} />
            </a>
          ))}
        </div>
      ) : null}

      {lab ? (
        <div className="activity-actions">
          <button
            type="button"
            className="activity-action"
            onClick={onExport}
            disabled={reportLoading}
          >
            <FileText size={13} />
            {en.activity.report}
          </button>
          <button
            type="button"
            className="activity-action"
            onClick={onPktExport}
            disabled={lab.demo || exporting || lab.status !== "deployed"}
            title={lab.status !== "deployed" ? en.activity.pktHint : undefined}
          >
            {exporting ? <Loader2 size={13} className="btn-spin" /> : <Download size={13} />}
            {exporting ? en.exportPkt.running : en.activity.pkt}
          </button>
        </div>
      ) : null}
    </div>
  );
}
