"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Download,
  FileText,
  Network,
  PanelRightClose,
  ShieldCheck,
} from "lucide-react";
import { en } from "@/lib/i18n/en";
import type { Lab } from "@/lib/lab/schema";
import { assessLab, canonicalProject, labStats } from "@/lib/lab/requirements";
import { cleanTitle, formatBytes, formatDate } from "@/lib/lab/format";
import { artifactSrc } from "@/lib/lab/url";
import { LAB_HEALTH_LABEL } from "@/lib/lab/status";
import { labHref } from "@/lib/workspace/routes";

type PanelTab = "summary" | "files" | "views";

export function ContextPanel({
  lab,
  open,
  onClose,
}: {
  lab: Lab;
  open: boolean;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<PanelTab>("summary");
  const assessment = assessLab(lab);
  const stats = labStats(lab);
  const project = canonicalProject(lab);
  const issues = assessment.deviations.slice(0, 3);

  return (
    <aside className="ws-context" data-open={open ? "true" : "false"} aria-hidden={!open}>
      <header className="ws-context-head">
        <h2>{en.workspace.context.title}</h2>
        <button
          type="button"
          className="ws-icon-btn"
          aria-label={en.workspace.context.close}
          title={en.workspace.context.close}
          onClick={onClose}
        >
          <PanelRightClose size={15} />
        </button>
      </header>

      <div className="ws-context-tabs" role="tablist" aria-label={en.workspace.context.title}>
        {(["summary", "files", "views"] as const).map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            data-active={tab === item}
            onClick={() => setTab(item)}
          >
            {en.workspace.context.tabs[item]}
          </button>
        ))}
      </div>

      <div className="ws-context-body">
        <div className="ws-context-card">
          <span className="ws-context-mark">
            <Network size={16} />
          </span>
          <div className="ws-context-card-text">
            <strong>{cleanTitle(lab.prompt || lab.title)}</strong>
            <span>
              {lab.mode === "deploy" ? en.workspace.context.deploy : en.workspace.context.planOnly}
              {lab.demo ? ` · ${en.workspace.nav.demo}` : ""}
            </span>
          </div>
          {project ? (
            <a
              className="ws-icon-btn"
              href={artifactSrc(lab.id, project.file)}
              download={project.file}
              aria-label={en.workspace.context.download}
              title={en.workspace.context.download}
            >
              <Download size={14} />
            </a>
          ) : null}
        </div>

        {tab === "summary" ? (
          <>
            <div className="ws-context-stats">
              <div>
                <strong>{stats.devices}</strong>
                <span>{en.canvas.devices}</span>
              </div>
              <div>
                <strong>{stats.links}</strong>
                <span>{en.canvas.links}</span>
              </div>
              <div>
                <strong>
                  {assessment.summary.met}/{assessment.summary.total}
                </strong>
                <span>{en.report.requirementsMet}</span>
              </div>
              <div>
                <strong>{assessment.summary.unknown}</strong>
                <span>{en.workspace.context.unverified}</span>
              </div>
            </div>

            <div className="ws-context-status">
              <ShieldCheck size={14} />
              <span>{LAB_HEALTH_LABEL[assessment.health]}</span>
            </div>

            <h3 className="ws-context-heading">{en.workspace.context.issues}</h3>
            {issues.length === 0 ? (
              <p className="ws-context-note">{en.workspace.overview.noIssues}</p>
            ) : (
              <ul className="ws-context-issues">
                {issues.map((issue) => (
                  <li key={issue.title}>
                    <strong>{issue.title}</strong>
                    <span>{issue.detail}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : null}

        {tab === "files" ? (
          <>
            <h3 className="ws-context-heading">{en.workspace.context.files}</h3>
            {lab.artifacts.length === 0 ? (
              <p className="ws-context-note">{en.workspace.context.noFiles}</p>
            ) : (
              <ul className="ws-context-files">
                {lab.artifacts.map((artifact) => (
                  <li key={artifact.file}>
                    <span className="ws-context-file-icon">
                      {/\.pkt$/i.test(artifact.file) ? (
                        /* eslint-disable-next-line @next/next/no-img-element -- fixed-size local file icon */
                        <img src="/icons/pkt-file.png" alt="" width={20} height={20} />
                      ) : (
                        <FileText size={15} />
                      )}
                    </span>
                    <div>
                      <strong>{artifact.file}</strong>
                      <span>
                        {formatBytes(artifact.bytes)} · {formatDate(artifact.at)}
                      </span>
                    </div>
                    <a
                      className="ws-icon-btn"
                      href={artifactSrc(lab.id, artifact.file)}
                      download={artifact.file}
                      aria-label={en.workspace.context.download}
                    >
                      <Download size={14} />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : null}

        {tab === "views" ? (
          <>
            <h3 className="ws-context-heading">{en.workspace.context.views}</h3>
            <ul className="ws-context-views">
              {(["topology", "configuration", "tests", "report"] as const).map((view) => (
                <li key={view}>
                  <Link href={labHref(lab.id, view)} onClick={onClose}>
                    <span>{en.workspace.tabs[view]}</span>
                    <ArrowRight size={14} />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </aside>
  );
}
