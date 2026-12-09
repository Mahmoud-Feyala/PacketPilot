"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { canonicalProject } from "@/lib/lab/requirements";
import { formatBytes } from "@/lib/lab/format";
import { artifactSrc } from "@/lib/lab/url";
import { toast } from "@/lib/workspace/toast";
import { useLab } from "../lab-context";

/**
 * The exported Packet Tracer project, next to the configurations it belongs to.
 * Export runs the same real save tool as the Export menu; nothing is claimed
 * until that call succeeds.
 */
export function ProjectCard() {
  const { lab, refresh } = useLab();
  const [busy, setBusy] = useState(false);
  if (!lab) return null;

  const project = canonicalProject(lab);
  const deployable =
    !lab.demo && lab.status === "deployed" && lab.checks.deploy?.ok === true;

  const exportProject = async () => {
    setBusy(true);
    try {
      const response = await fetch(`/api/labs/${lab.id}/export`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? en.workspace.export.failed);
      await refresh();
      toast(en.workspace.export.donePkt);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : en.workspace.export.failed, "error");
    } finally {
      setBusy(false);
    }
  };

  if (!project && !deployable) return null;

  return (
    <div className="ws-project">
      <span className="ws-project-icon">
        {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local file icon */}
        <img src="/icons/pkt-file.png" alt="" width={32} height={32} />
      </span>
      <div className="ws-project-text">
        <strong>{project?.file ?? `${lab.id}.pkt`}</strong>
        <span>
          {project
            ? `${en.workspace.chat.project.ready} · ${formatBytes(project.bytes)}`
            : en.workspace.chat.project.hint}
        </span>
      </div>
      {project ? (
        <a
          className="ws-btn"
          data-size="sm"
          href={artifactSrc(lab.id, project.file)}
          download={project.file}
        >
          <Download size={13} />
          {en.workspace.chat.project.download}
        </a>
      ) : (
        <button
          type="button"
          className="ws-btn"
          data-size="sm"
          disabled={busy}
          onClick={() => void exportProject()}
        >
          {busy ? <Loader2 size={13} className="ws-spin" /> : <Download size={13} />}
          {busy ? en.workspace.chat.project.exporting : en.workspace.chat.project.export}
        </button>
      )}
    </div>
  );
}
