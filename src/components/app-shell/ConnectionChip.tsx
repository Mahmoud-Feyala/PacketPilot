"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Plug } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { useRuntimeConfig } from "@/lib/config/use-config";

type OpencodeState =
  | { status: "unknown" }
  | { status: "ok"; version: string }
  | { status: "error"; error?: string };

type BridgeState =
  | { status: "unknown" }
  | { status: "checking" }
  | { status: "ok"; text: string }
  | { status: "error"; text: string };

export function ConnectionChip() {
  const { modelLabel, modelTitle } = useRuntimeConfig();
  const [opencode, setOpencode] = useState<OpencodeState>({ status: "unknown" });
  const [bridge, setBridge] = useState<BridgeState>({ status: "unknown" });
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/health", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.opencode?.ok) {
          setOpencode({ status: "ok", version: String(data.opencode.version ?? "") });
        } else {
          setOpencode({ status: "error", error: data?.opencode?.error });
        }
      })
      .catch(() => {
        if (!cancelled) setOpencode({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);

  const check = async () => {
    setBridge({ status: "checking" });
    try {
      const response = await fetch("/api/pt/status", { method: "POST" });
      const data = await response.json().catch(() => ({}));
      const text = typeof data.text === "string" ? data.text : "";
      if (!response.ok) {
        setBridge({ status: "error", text: data.error ?? text ?? en.workspace.connection.error });
        return;
      }
      setBridge({
        status: data.ok ? "ok" : "error",
        text,
      });
    } catch (cause) {
      setBridge({
        status: "error",
        text: cause instanceof Error ? cause.message : en.workspace.connection.error,
      });
    }
  };

  const problem =
    opencode.status === "error" || bridge.status === "error";
  const label =
    opencode.status === "error"
      ? en.workspace.connection.error
      : bridge.status === "error"
        ? en.workspace.connection.notReady
        : en.workspace.connection.ready;

  return (
    <div className="ws-popover-wrap" ref={wrap}>
      <button
        type="button"
        className="ws-chip ws-conn-chip"
        data-health={problem ? "failed" : "idle"}
        data-conn={problem ? "down" : bridge.status === "ok" ? "ok" : "idle"}
        aria-expanded={open}
        aria-label={`${en.workspace.connection.packetTracer}: ${label}`}
        title={`${en.workspace.connection.packetTracer}: ${label}`}
        onClick={() => setOpen((value) => !value)}
      >
        <Plug size={12} aria-hidden />
        <span className="ws-dot" data-state={problem ? "err" : "ok"} />
        <span className="ws-connection-label">{label}</span>
        <ChevronDown size={12} />
      </button>

      {open ? (
        <div className="ws-popover" role="dialog" aria-label={en.workspace.connection.label}>
          <h3>{en.workspace.connection.label}</h3>
          <dl className="ws-kv">
            <dt>{en.workspace.connection.opencode}</dt>
            <dd data-state={opencode.status === "ok" ? "ok" : opencode.status === "error" ? "err" : undefined}>
              {opencode.status === "ok"
                ? `${en.workspace.connection.version} ${opencode.version}`.trim()
                : opencode.status === "error"
                  ? en.workspace.connection.error
                  : en.workspace.connection.checking}
            </dd>

            <dt>{en.workspace.connection.model}</dt>
            <dd title={modelTitle}>{modelLabel}</dd>

            <dt>{en.workspace.connection.packetTracer}</dt>
            <dd data-state={bridge.status === "ok" ? "ok" : bridge.status === "error" ? "err" : undefined}>
              {bridge.status === "ok"
                ? en.workspace.connection.connected
                : bridge.status === "error"
                  ? en.workspace.connection.notRunning
                  : bridge.status === "checking"
                    ? en.workspace.connection.checking
                    : en.workspace.connection.unavailable}
            </dd>
          </dl>

          {bridge.status === "ok" || bridge.status === "error" ? (
            bridge.text ? (
              <p style={{ margin: "10px 0 0", color: "var(--muted)", fontFamily: "var(--mono)", fontSize: 11, whiteSpace: "pre-wrap" }}>
                {bridge.text}
              </p>
            ) : null
          ) : null}

          <div className="ws-popover-foot">
            <button
              type="button"
              className="ws-btn"
              data-size="sm"
              onClick={() => void check()}
              disabled={bridge.status === "checking"}
            >
              <Plug size={13} />
              {bridge.status === "checking" ? en.workspace.connection.checking : en.workspace.connection.check}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
