"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleHelp,
  FileCheck2,
  Play,
  XCircle,
} from "lucide-react";
import { en } from "@/lib/i18n/en";
import { useLab } from "../lab-context";
import { assessLab } from "@/lib/lab/requirements";
import { COVERAGE_LABEL, type CoverageState } from "@/lib/lab/status";
import { useBridge } from "@/lib/workspace/use-bridge";
import {
  buildTestGraph,
  edgePath,
  formatValidationRaw,
  parsePingDetail,
  parseValidation,
  splitTarget,
  type TestGraph,
} from "@/lib/workspace/testview";

function StateIcon({ state }: { state: CoverageState }) {
  if (state === "met") return <CheckCircle2 size={14} aria-hidden />;
  if (state === "partial") return <AlertTriangle size={14} aria-hidden />;
  if (state === "not_met") return <XCircle size={14} aria-hidden />;
  return <CircleHelp size={14} aria-hidden />;
}

function CoverageDonut({ met, total }: { met: number; total: number }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const fraction = total > 0 ? met / total : 0;
  const complete = total > 0 && met === total;
  return (
    <div className="ws-donut" role="img" aria-label={`${met}/${total}`}>
      <svg viewBox="0 0 84 84" className="ws-donut-svg" aria-hidden>
        <circle className="ws-donut-track" cx="42" cy="42" r={radius} />
        <circle
          className="ws-donut-value"
          data-complete={complete ? "true" : "false"}
          cx="42"
          cy="42"
          r={radius}
          strokeDasharray={`${fraction * circumference} ${circumference}`}
        />
      </svg>
      <span className="ws-donut-text">
        <strong>{total > 0 ? `${Math.round(fraction * 100)}%` : "—"}</strong>
        <small>
          {met}/{total}
        </small>
      </span>
    </div>
  );
}

function CoverageBar({
  summary,
}: {
  summary: { total: number; met: number; partial: number; notMet: number; unknown: number };
}) {
  const segments: Array<{ state: CoverageState; count: number }> = [
    { state: "met", count: summary.met },
    { state: "partial", count: summary.partial },
    { state: "not_met", count: summary.notMet },
    { state: "unknown", count: summary.unknown },
  ];
  return (
    <div className="ws-covbar-wrap">
      <div className="ws-covbar" role="img" aria-label={`${summary.met} of ${summary.total}`}>
        {segments
          .filter((segment) => segment.count > 0)
          .map((segment) => (
            <span
              key={segment.state}
              className="ws-covbar-seg"
              data-state={segment.state}
              style={{ flexGrow: segment.count }}
              title={`${COVERAGE_LABEL[segment.state]}: ${segment.count}`}
            />
          ))}
      </div>
      <ul className="ws-covbar-legend">
        {segments.map((segment) => (
          <li key={segment.state} data-state={segment.state}>
            <StateIcon state={segment.state} />
            {COVERAGE_LABEL[segment.state]}
            <strong>{segment.count}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PingGraph({ graph }: { graph: TestGraph }) {
  const byName = new Map(graph.nodes.map((node) => [node.name, node]));
  return (
    <div className="ws-ping-graph">
      <svg
        viewBox={`0 0 ${graph.width} ${graph.height}`}
        role="img"
        aria-label={en.report.pingMatrix}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          {graph.edges.map((edge, index) => (
            <marker
              key={`arrow-${index}`}
              id={`ws-ping-arrow-${index}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" className="ws-ping-arrowhead" data-result={edge.result} />
            </marker>
          ))}
        </defs>
        {graph.edges.map((edge, index) => {
          const from = byName.get(edge.from);
          const to = byName.get(edge.to);
          if (!from || !to) return null;
          const labelX = edge.selfLoop ? from.x : (from.x + to.x) / 2;
          const labelY = edge.selfLoop
            ? from.y - 66
            : (from.y + to.y) / 2 + (edge.curve !== 0 ? edge.curve / 2 : 0) - 8;
          const label = edge.counts
            ? `${edge.counts.received}/${edge.counts.sent}`
            : edge.result;
          return (
            <g key={`${edge.from}-${edge.to}-${index}`}>
              <path
                d={edgePath(edge, graph.nodes)}
                className="ws-ping-edge"
                data-result={edge.result}
                markerEnd={`url(#ws-ping-arrow-${index})`}
              />
              <text x={labelX} y={labelY} className="ws-ping-edge-label" textAnchor="middle">
                {label}
              </text>
            </g>
          );
        })}
        {graph.nodes.map((node) => (
          <g key={node.name} className="ws-ping-node">
            <rect x={node.x - 52} y={node.y - 20} width="104" height="40" rx="9" />
            <text x={node.x} y={node.y - 1} className="ws-ping-node-name" textAnchor="middle">
              {node.name}
            </text>
            {node.address ? (
              <text x={node.x} y={node.y + 13} className="ws-ping-node-addr" textAnchor="middle">
                {node.address}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
    </div>
  );
}

function ReplyDots({ sent, received }: { sent: number; received: number }) {
  if (sent <= 0) return null;
  return (
    <span className="ws-reply-dots" aria-hidden>
      {Array.from({ length: sent }).map((_, index) => (
        <i key={index} data-on={index < received ? "true" : "false"} />
      ))}
    </span>
  );
}

function pingSentence(result: string, from: string, to: string): string {
  const t = en.workspace.tests;
  // replaceAll: failedSentence mentions {to} twice, a single replace would
  // leave the second placeholder literal in the card.
  if (result === "Passed") return t.passedSentence.replaceAll("{from}", from).replaceAll("{to}", to);
  if (result === "Failed") return t.failedSentence.replaceAll("{from}", from).replaceAll("{to}", to);
  return t.notRunSentence;
}

function ValidationPanel({ text, ok }: { text: string; ok: boolean }) {
  const parsed = parseValidation(text);
  const t = en.workspace.tests;
  if (!parsed.isJson) {
    return (
      <div className="ws-valid">
        <p className="ws-valid-banner" data-ok={ok ? "true" : "false"}>
          {ok ? <FileCheck2 size={15} aria-hidden /> : <XCircle size={15} aria-hidden />}
          <span>{text.split(/\r?\n/)[0]}</span>
        </p>
        <pre className="ws-code ws-valid-raw">{text}</pre>
      </div>
    );
  }
  const valid = parsed.valid ?? ok;
  return (
    <div className="ws-valid">
      <p className="ws-valid-banner" data-ok={valid ? "true" : "false"}>
        {valid ? <FileCheck2 size={15} aria-hidden /> : <XCircle size={15} aria-hidden />}
        <span>{parsed.summary ?? (valid ? t.validPlan : t.invalidPlan)}</span>
      </p>
      <div className="ws-valid-stats">
        <span className="ws-valid-stat" data-tone={parsed.errorCount === 0 ? "ok" : "err"}>
          {t.errorsCount.replace("{count}", String(parsed.errorCount))}
        </span>
        <span className="ws-valid-stat" data-tone={parsed.warningCount === 0 ? "ok" : "warn"}>
          {t.warningsCount.replace("{count}", String(parsed.warningCount))}
        </span>
      </div>
      {parsed.errors.length > 0 ? (
        <ul className="ws-valid-list" data-tone="err">
          {parsed.errors.map((entry, index) => (
            <li key={index}>{entry}</li>
          ))}
        </ul>
      ) : null}
      {parsed.warnings.length > 0 ? (
        <ul className="ws-valid-list" data-tone="warn">
          {parsed.warnings.map((entry, index) => (
            <li key={index}>{entry}</li>
          ))}
        </ul>
      ) : null}
      <details className="ws-raw-details">
        <summary>{t.rawOutput}</summary>
        <pre className="ws-code ws-valid-raw">{formatValidationRaw(text)}</pre>
      </details>
    </div>
  );
}

export function TestsTab() {
  const { lab, running, run } = useLab();
  const bridge = useBridge();
  if (!lab) return null;
  const assessment = assessLab(lab);
  const validation = lab.checks.validation;
  const canRun = !running && bridge.state === "ready";
  const pingsPassed = assessment.pings.filter((ping) => ping.result === "Passed").length;
  const graph = buildTestGraph(assessment.pings);
  const t = en.workspace.tests;

  return (
    <div className="ws-content">
      <div className="ws-page">
        <div className="ws-tests-head">
          <div>
            <h1 className="ws-page-heading">{en.workspace.tabs.tests}</h1>
            <p className="ws-tests-lead">
              {assessment.summary.met} of {assessment.summary.total}{" "}
              {en.report.requirementsMet.toLowerCase()}
              {assessment.pings.length > 0
                ? ` · ${t.pingsPassed.replace("{passed}", String(pingsPassed)).replace("{total}", String(assessment.pings.length))}`
                : ""}
              .
            </p>
          </div>
          <button
            type="button"
            className="ws-btn"
            data-variant="primary"
            disabled={!canRun}
            title={canRun ? t.runHint : t.notConnected}
            onClick={() => void run(lab.mode)}
          >
            <Play size={13} />
            {running ? t.running : t.run}
          </button>
        </div>

        <section className="ws-section ws-test-hero" aria-label={t.coverageGraph}>
          <CoverageDonut met={assessment.summary.met} total={assessment.summary.total} />
          <div className="ws-test-hero-side">
            <h2 className="ws-section-title">
              <span>{t.coverageGraph}</span>
            </h2>
            <CoverageBar summary={assessment.summary} />
          </div>
        </section>

        <section className="ws-section">
          <h2 className="ws-section-title">
            <span>{en.report.coverage}</span>
            <span>
              {assessment.summary.met}/{assessment.summary.total}
            </span>
          </h2>
          <div className="ws-table-wrap">
            <table className="ws-table">
              <caption className="ws-visually-hidden">{en.report.coverage}</caption>
              <thead>
                <tr>
                  <th>{en.report.requirement}</th>
                  <th>{en.report.result}</th>
                  <th>{en.report.evidence}</th>
                </tr>
              </thead>
              <tbody>
                {assessment.coverage.map((entry) => (
                  <tr key={entry.id}>
                    <td>{entry.text}</td>
                    <td>
                      <span className="ws-result ws-result-icon" data-state={entry.state}>
                        <StateIcon state={entry.state} />
                        {COVERAGE_LABEL[entry.state]}
                      </span>
                    </td>
                    <td>{entry.evidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="ws-section">
          <h2 className="ws-section-title">
            <span>{en.report.pingMatrix}</span>
            <span>
              {pingsPassed}/{assessment.pings.length}
            </span>
          </h2>
          {assessment.pings.length === 0 ? (
            <p className="ws-note">{t.noPings}</p>
          ) : (
            <>
              <PingGraph graph={graph} />
              <div className="ws-ping-cards">
                {assessment.pings.map((ping, index) => {
                  const target = splitTarget(ping.target);
                  const counts = parsePingDetail(ping.detail);
                  return (
                    <article
                      key={`${ping.from}-${ping.target}-${index}`}
                      className="ws-ping-card"
                      data-result={ping.result}
                    >
                      <div className="ws-ping-route">
                        <span className="ws-ping-device">{ping.from}</span>
                        <ArrowRight size={16} aria-hidden />
                        <span className="ws-ping-device">
                          {target.device}
                          {target.address ? (
                            <small className="mono-value"> ({target.address})</small>
                          ) : null}
                        </span>
                        <span className="ws-result" data-state={ping.result}>
                          {ping.result}
                        </span>
                      </div>
                      <p className="ws-ping-sentence">
                        {pingSentence(ping.result, ping.from, target.device)}
                      </p>
                      <div className="ws-ping-evidence">
                        {counts ? (
                          <>
                            <ReplyDots sent={counts.sent} received={counts.received} />
                            <span>
                              {t.replies
                                .replace("{received}", String(counts.received))
                                .replace("{sent}", String(counts.sent))}
                              {counts.lossPct !== null
                                ? ` · ${t.loss.replace("{pct}", String(counts.lossPct))}`
                                : ""}
                            </span>
                          </>
                        ) : (
                          <span className="ws-ping-detail">{ping.detail}</span>
                        )}
                        <span className="ws-ping-expected">
                          {en.report.expected}: {ping.expected}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <section className="ws-section">
          <h2 className="ws-section-title">
            <span>{en.report.validation}</span>
          </h2>
          {validation ? (
            <ValidationPanel text={validation.text} ok={validation.ok} />
          ) : (
            <p className="ws-note">{en.workspace.states.noPlanBody}</p>
          )}
        </section>
      </div>
    </div>
  );
}
