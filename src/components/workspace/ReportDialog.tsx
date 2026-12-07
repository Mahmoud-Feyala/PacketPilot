"use client";

import { Copy, Download, X } from "lucide-react";
import { en } from "@/lib/i18n/en";

export function ReportDialog({
  open,
  markdown,
  loading,
  onClose,
}: {
  open: boolean;
  markdown: string;
  loading: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  const download = () => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "packetpilot-report.md";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="dialog" onClick={(event) => event.stopPropagation()}>
        <div className="dialog-head">
          <h2>{en.report.title}</h2>
          <span className="spacer" style={{ flex: 1 }} />
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void navigator.clipboard.writeText(markdown)}
            disabled={!markdown}
          >
            <Copy size={12} />
            {en.report.copy}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={download}
            disabled={!markdown}
          >
            <Download size={12} />
            {en.report.download}
          </button>
          <button type="button" className="icon-btn" onClick={onClose} title={en.report.close}>
            <X size={15} />
          </button>
        </div>
        <div className="dialog-body">
          {loading ? (
            <div className="empty">{en.report.generating}</div>
          ) : markdown ? (
            <pre>{markdown}</pre>
          ) : (
            <div className="empty">{en.report.empty}</div>
          )}
        </div>
      </div>
    </div>
  );
}
