"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileCode2, FileText, Printer } from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Lab } from "@/lib/lab/schema";
import { filterConfiguration, preferredConfigurations } from "@/lib/lab/requirements";
import { toast } from "@/lib/workspace/toast";

function download(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function configPackage(lab: Lab): string {
  const configurations = preferredConfigurations(lab);
  if (configurations.length === 0) {
    return `${lab.id} — no device configuration was captured.\n`;
  }
  const parts = [
    `${lab.id} — device configurations`,
    `Mode: ${lab.mode === "deploy" ? "Deploy" : "Plan only"}`,
    "",
  ];
  for (const configuration of configurations) {
    parts.push(
      "=".repeat(64),
      `${configuration.device} (${configuration.source === "running" ? "read back" : "reference"})`,
      "=".repeat(64),
      configuration.source === "running"
        ? filterConfiguration(configuration.text)
        : configuration.text.trim(),
      "",
    );
  }
  return parts.join("\n");
}

export function ExportMenu({
  lab,
  onRefresh,
  disabled,
}: {
  lab: Lab | null;
  onRefresh?: () => Promise<void> | void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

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

  const exportPkt = async () => {
    if (!lab) return;
    setOpen(false);
    setBusy("pkt");
    try {
      const response = await fetch(`/api/labs/${lab.id}/export`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? en.workspace.export.failed);
      await onRefresh?.();
      toast(en.workspace.export.donePkt);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : en.workspace.export.failed, "error");
    } finally {
      setBusy(null);
    }
  };

  const exportMarkdown = async () => {
    if (!lab) return;
    setOpen(false);
    setBusy("markdown");
    try {
      const response = await fetch(`/api/labs/${lab.id}/report`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? en.workspace.export.failed);
      download(`${lab.id}-report.md`, String(data.markdown ?? ""), "text/markdown;charset=utf-8");
      await onRefresh?.();
      toast(en.workspace.export.doneMarkdown);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : en.workspace.export.failed, "error");
    } finally {
      setBusy(null);
    }
  };

  const exportConfigs = () => {
    if (!lab) return;
    setOpen(false);
    download(`${lab.id}-configurations.txt`, configPackage(lab), "text/plain;charset=utf-8");
    toast(en.workspace.export.doneConfigs);
  };

  const openPdf = () => {
    if (!lab) return;
    setOpen(false);
    window.open(`/app/labs/${lab.id}/report?print=1`, "_blank", "noopener,noreferrer");
  };

  const pktAvailable = Boolean(lab && !lab.demo && lab.status === "deployed" && lab.checks.deploy?.ok);

  return (
    <div className="ws-popover-wrap" ref={wrap}>
      <button
        type="button"
        className="ws-btn"
        data-size="sm"
        aria-expanded={open}
        aria-haspopup="menu"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        <Download size={14} />
        <span className="ws-export-label">{en.workspace.export.menu}</span>
        <ChevronDown size={12} />
      </button>

      {open ? (
        <div className="ws-menu" role="menu" style={{ minWidth: 240 }}>
          <button
            type="button"
            role="menuitem"
            onClick={() => void exportPkt()}
            disabled={!pktAvailable || busy === "pkt"}
            title={pktAvailable ? undefined : en.workspace.export.pktHint}
          >
            <FileCode2 size={14} />
            {en.workspace.export.pkt}
          </button>
          <button type="button" role="menuitem" onClick={openPdf} disabled={!lab}>
            <Printer size={14} />
            {en.workspace.export.pdf}
          </button>
          <button type="button" role="menuitem" onClick={() => void exportMarkdown()} disabled={!lab || busy === "markdown"}>
            <FileText size={14} />
            {en.workspace.export.markdown}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={exportConfigs}
            disabled={!lab}
            title={en.workspace.export.configsHint}
          >
            <FileCode2 size={14} />
            {en.workspace.export.configs}
          </button>
        </div>
      ) : null}
    </div>
  );
}
