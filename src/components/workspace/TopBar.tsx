"use client";

import { Download, PlayCircle, RefreshCw } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { PRODUCT_NAME } from "@/lib/config/product";
import type { Lab } from "@/lib/lab/schema";

export type ConnectionState =
  | { status: "unknown" }
  | { status: "checking" }
  | { status: "ok"; detail: string }
  | { status: "error"; detail: string };

function pillState(state: ConnectionState): "ok" | "err" | "warn" {
  if (state.status === "ok") return "ok";
  if (state.status === "error") return "err";
  return "warn";
}

function pillText(state: ConnectionState, okLabel: string): string {
  if (state.status === "ok") return okLabel;
  if (state.status === "error") return state.detail;
  if (state.status === "checking") return en.topbar.checking;
  return en.topbar.unknown;
}

export function TopBar({
  lab,
  opencode,
  packetTracer,
  checking,
  onCheck,
  onExport,
  onPktExport,
  exporting,
  onDemo,
}: {
  lab: Lab | null;
  opencode: ConnectionState;
  packetTracer: ConnectionState;
  checking: boolean;
  onCheck: () => void;
  onExport: () => void;
  onPktExport: () => void;
  exporting: boolean;
  onDemo: () => void;
}) {
  return (
    <header className="topbar">
      <div className="topbar-title">
        <strong>{lab?.title ?? PRODUCT_NAME}</strong>
        <span>
          {lab
            ? `${lab.mode === "deploy" ? en.request.deploy : en.request.planOnly} · ${lab.id}`
            : en.appTagline}
        </span>
      </div>

      <div className="topbar-actions">
        <span className="pill" title={opencode.status === "error" ? opencode.detail : ""}>
          <span className="dot" data-state={pillState(opencode)} />
          {en.topbar.opencode}: {pillText(opencode, opencode.status === "ok" ? opencode.detail : en.topbar.connected)}
        </span>
        <span
          className="pill"
          title={packetTracer.status === "error" ? packetTracer.detail : ""}
        >
          <span className="dot" data-state={pillState(packetTracer)} />
          {en.topbar.packetTracer}:{" "}
          {pillText(
            packetTracer,
            packetTracer.status === "ok" ? en.topbar.connected : en.topbar.connected,
          )}
        </span>

        <button
          type="button"
          className="btn btn-sm"
          onClick={onCheck}
          disabled={checking}
        >
          <RefreshCw size={12} className={checking ? "btn-spin" : undefined} />
          {checking ? en.topbar.checking : en.topbar.check}
        </button>
        <button
          type="button"
          className="btn btn-sm btn-export"
          onClick={onPktExport}
          disabled={!lab || exporting || lab.status !== "deployed"}
        >
          <Download size={12} className={exporting ? "btn-spin" : undefined} />
          {exporting ? en.exportPkt.running : en.exportPkt.idle}
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={onExport}
          disabled={!lab}
        >
          <Download size={12} />
          {en.report.export}
        </button>
        <button type="button" className="btn btn-sm" onClick={onDemo} title={en.demo.hint}>
          <PlayCircle size={12} />
          {en.nav.demo}
        </button>
      </div>
    </header>
  );
}
