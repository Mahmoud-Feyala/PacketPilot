"use client";

import { useState } from "react";
import { Copy, Download, Printer, X } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { PRODUCT_NAME } from "@/lib/config/product";
import { artifactSrc } from "@/lib/lab/url";
import { formatBytes, formatDay } from "@/lib/lab/format";
import { COVERAGE_LABEL, LAB_HEALTH_LABEL, type LabHealth } from "@/lib/lab/status";
import {
  assessLab,
  derivedConnectivityOk,
  filterConfiguration,
  preferredConfigurations,
} from "@/lib/lab/requirements";
import { buildGraph, LAN_ZONE_COLORS } from "@/lib/topology/graph";
import { isNetworkDevice, planCounts, type Plan } from "@/lib/plan/schema";
import { ipTable } from "@/lib/plan/ip";
import type { Lab } from "@/lib/lab/schema";
import { printLabReport } from "@/lib/workspace/print";
import { toast } from "@/lib/workspace/toast";

function TopologyFigure({ plan }: { plan: Plan }) {
  const devices = plan.devices.filter(isNetworkDevice);
  const graph = buildGraph(plan);
  const graphPositions = new Map(
    graph.nodes.map((node) => [node.id, node.position]),
  );
  const points = devices.map(
    (device) => graphPositions.get(device.name) ?? { x: device.x, y: device.y },
  );
  const width = 960;
  const height = 430;
  const nodeWidth = 176;
  const nodeHeight = 68;
  const pad = 44;
  const minX = Math.min(...points.map((point) => point.x));
  const maxX = Math.max(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxY = Math.max(...points.map((point) => point.y));
  const scale = Math.min(
    (width - pad * 2 - nodeWidth) / Math.max(1, maxX - minX),
    (height - pad * 2 - nodeHeight) / Math.max(1, maxY - minY),
    1,
  );
  const positions = new Map(
    devices.map((device) => [
      device.name,
      {
        x:
          pad +
          ((graphPositions.get(device.name)?.x ?? device.x) - minX) * scale +
          nodeWidth / 2,
        y:
          pad +
          ((graphPositions.get(device.name)?.y ?? device.y) - minY) * scale +
          nodeHeight / 2,
      },
    ]),
  );

  return (
    <figure className="report-figure">
      <div className="report-figure-heading">
        <div>
          <span className="report-kicker">{en.report.visualOverview}</span>
          <h2>{en.report.topologyMap}</h2>
        </div>
        <span className="report-figure-count">
          {planCounts(plan).devices} {en.report.devices} · {plan.links.length} {en.report.links}
        </span>
      </div>
      <svg
        className="report-topology-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={en.report.topologyMap}
      >
        <defs>
          <pattern id="report-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill="#e4e4e7" />
          </pattern>
        </defs>
        <rect width={width} height={height} rx="12" fill="#fafafa" />
        <rect width={width} height={height} rx="12" fill="url(#report-grid)" />
        {graph.zones.map((zone) => {
          const color = LAN_ZONE_COLORS[zone.index % LAN_ZONE_COLORS.length];
          const cx = pad + (zone.x - minX) * scale + nodeWidth / 2;
          const cy = pad + (zone.y - minY) * scale + nodeHeight / 2;
          const rx = (zone.width * scale) / 2;
          const ry = (zone.height * scale) / 2;
          return (
            <g key={zone.id}>
              <ellipse
                cx={cx}
                cy={cy}
                rx={rx}
                ry={ry}
                fill={color.fill}
                fillOpacity="0.12"
                stroke={color.stroke}
                strokeWidth="1.5"
              />
              <text
                x={cx}
                y={cy - ry + 16}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill={color.stroke}
              >
                {`${en.workspace.topology.lan} ${zone.index + 1} · ${zone.label}`}
              </text>
            </g>
          );
        })}
        {plan.links.map((link, index) => {
          const a = positions.get(link.device_a);
          const b = positions.get(link.device_b);
          if (!a || !b) return null;
          return (
            <g key={`${link.device_a}-${link.device_b}-${index}`}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#a1a1aa" strokeWidth="2" />
              <text
                x={(a.x + b.x) / 2}
                y={(a.y + b.y) / 2 - 7}
                textAnchor="middle"
                className="report-svg-link-label"
              >
                {link.port_a} — {link.port_b}
              </text>
            </g>
          );
        })}
        {devices.map((device) => {
          const point = positions.get(device.name);
          if (!point) return null;
          const x = point.x - nodeWidth / 2;
          const y = point.y - nodeHeight / 2;
          const tint =
            device.category === "router"
              ? "#09090b"
              : device.category === "switch"
                ? "#3f3f46"
                : "#71717a";
          const address = Object.values(device.interfaces ?? {})[0] ?? device.role;
          return (
            <g key={device.name}>
              <rect x={x} y={y} width={nodeWidth} height={nodeHeight} rx="9" fill="#ffffff" stroke="#e4e4e7" />
              <rect x={x} y={y} width="5" height={nodeHeight} rx="2.5" fill={tint} />
              <text x={x + 17} y={y + 27} className="report-svg-device">{device.name}</text>
              <text x={x + 17} y={y + 47} className="report-svg-model">{device.model}</text>
              {address ? (
                <text x={x + nodeWidth - 10} y={y + 47} textAnchor="end" className="report-svg-address">
                  {address}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <figcaption>{en.report.topologyCaption}</figcaption>
    </figure>
  );
}

function StatusPill({ health }: { health: LabHealth }) {
  return (
    <span className="report-status-pill" data-status={health}>
      {LAB_HEALTH_LABEL[health]}
    </span>
  );
}

export function ReportDialog({
  open,
  markdown,
  lab,
  loading,
  onClose,
}: {
  open: boolean;
  markdown: string;
  lab: Lab | null;
  loading: boolean;
  onClose: () => void;
}) {
  const [printing, setPrinting] = useState(false);
  if (!open) return null;

  const print = () => {
    if (!lab) return;
    setPrinting(true);
    // Same standalone document as the Report tab: reliable A4 output instead
    // of @media print rules over this dialog.
    printLabReport(lab.id, en.report.savePdf);
    toast(en.report.pdfHint);
    window.setTimeout(() => setPrinting(false), 1200);
  };

  const download = () => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${lab?.id ?? "packetpilot"}-report.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const assessment = lab ? assessLab(lab) : null;
  const connectivityPassed = lab ? derivedConnectivityOk(lab) === true : false;
  const devices = lab?.plan?.devices.filter(isNetworkDevice) ?? [];
  const addressing = lab?.plan ? ipTable(lab.plan) : [];
  const configurations = lab ? preferredConfigurations(lab) : [];
  const screenshots =
    lab?.artifacts.filter((artifact) => /\.(png|jpe?g|webp)$/i.test(artifact.file)) ?? [];
  const topologyScreenshot = screenshots.find((artifact) => artifact.purpose === "topology");
  const connectivityScreenshot = screenshots.find((artifact) => artifact.purpose === "connectivity");

  return (
    <div className="overlay report-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="dialog report-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="dialog-head report-toolbar">
          <div className="report-toolbar-title">
            <span className="report-toolbar-mark">N</span>
            <div>
              <h2>{en.report.title}</h2>
              <span>{assessment?.title ?? en.report.empty}</span>
            </div>
          </div>
          <span className="spacer" />
          <button type="button" className="btn btn-sm" onClick={() => print()} disabled={!lab || loading || printing}>
            <Printer size={13} />
            {printing ? en.report.preparingPdf : en.report.savePdf}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => void navigator.clipboard.writeText(markdown)} disabled={!markdown}>
            <Copy size={13} />
            {en.report.copy}
          </button>
          <button type="button" className="btn btn-sm" onClick={download} disabled={!markdown}>
            <Download size={13} />
            {en.report.download}
          </button>
          <button type="button" className="icon-btn" onClick={onClose} title={en.report.close}>
            <X size={15} />
          </button>
        </div>

        <div className="dialog-body report-preview-body">
          {loading ? (
            <div className="empty">{en.report.generating}</div>
          ) : !lab ? (
            <div className="empty">{en.report.empty}</div>
          ) : (
            <article id="report-print-area" className="report-document">
              <header className="report-cover">
                <div className="report-cover-top">
                  <span className="report-brand"><span className="report-brand-mark"><span /></span> {PRODUCT_NAME}</span>
                  <span className="report-cover-label">{en.report.labReport}</span>
                </div>
                <div className="report-cover-main">
                  <span className="report-kicker">{en.report.engineeringBrief}</span>
                  <h1>{assessment?.title ?? lab.title}</h1>
                  <p>{lab.demo ? en.report.recordedDemoDisclaimer : assessment?.solution ?? lab.prompt}</p>
                  <div className="report-cover-meta">
                    {assessment ? <StatusPill health={assessment.health} /> : null}
                    <span>{lab.mode === "deploy" ? en.report.deployMode : en.report.planMode}</span>
                    <span>{formatDay(lab.updatedAt)}</span>
                    {lab.demo ? <span>{en.demo.label}</span> : null}
                  </div>
                </div>
                <div className="report-cover-foot">
                  <span>{lab.id}</span>
                  <span>{en.report.generatedLocally}</span>
                </div>
              </header>

              <section className="report-section report-executive">
                {lab.demo ? (
                  <div className="report-demo-disclaimer">{en.report.recordedDemoDisclaimer}</div>
                ) : null}
                <div className="report-section-heading">
                  <span className="report-kicker">{en.report.atAGlance}</span>
                  <h2>{en.report.executiveSummary}</h2>
                </div>
                <div className="report-metrics">
                  <article><span>{en.report.devices}</span><strong>{assessment?.stats.devices ?? 0}</strong></article>
                  <article><span>{en.report.links}</span><strong>{assessment?.stats.links ?? 0}</strong></article>
                  <article><span>{en.report.ipEndpoints}</span><strong>{assessment?.stats.endpoints ?? 0}</strong></article>
                  <article><span>{en.report.evidenceFiles}</span><strong>{assessment?.stats.evidenceFiles ?? 0}</strong></article>
                </div>
                <div className="report-request-card">
                  <span className="report-kicker">{en.report.originalRequest}</span>
                  <p>{lab.prompt}</p>
                </div>
              </section>

              {assessment && assessment.coverage.length ? (
                <section className="report-section">
                  <div className="report-section-heading">
                    <span className="report-kicker">{en.report.result}</span>
                    <h2>{en.report.coverage}</h2>
                  </div>
                  <div className="report-table-wrap">
                    <table>
                      <thead><tr><th>{en.report.requirement}</th><th>{en.report.result}</th><th>{en.report.evidence}</th></tr></thead>
                      <tbody>{assessment.coverage.map((entry) => (
                        <tr key={entry.id}>
                          <td>{entry.text}</td>
                          <td>{COVERAGE_LABEL[entry.state]}</td>
                          <td>{entry.evidence}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                </section>
              ) : null}

              {assessment && assessment.deviations.length ? (
                <section className="report-section">
                  <div className="report-section-heading">
                    <span className="report-kicker">{en.report.result}</span>
                    <h2>{en.report.deviations}</h2>
                  </div>
                  <ul className="report-notes">
                    {assessment.deviations.map((deviation) => (
                      <li key={deviation.title}><strong>{deviation.title}</strong> — {deviation.detail}</li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {lab.plan ? (
                <section className="report-section">
                  <div className="report-section-heading">
                    <span className="report-kicker">{en.report.design}</span>
                    <h2>{en.report.topologyDesign}</h2>
                  </div>
                  <TopologyFigure plan={lab.plan} />
                  <div className="report-data-section">
                    <h3>{en.report.deviceInventory}</h3>
                    <div className="report-table-wrap">
                      <table>
                        <thead><tr><th>{en.report.device}</th><th>{en.report.model}</th><th>{en.report.role}</th><th>{en.report.vlan}</th><th>{en.report.interfaces}</th></tr></thead>
                        <tbody>{devices.map((device) => (
                          <tr key={device.name}>
                            <td><strong>{device.name}</strong></td>
                            <td>{device.model}</td>
                            <td>{device.role || device.category}</td>
                            <td>{device.vlan || "—"}</td>
                            <td>{Object.entries(device.interfaces).map(([name, value]) => `${name}: ${value}`).join("; ") || "—"}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  </div>
                  {addressing.length ? (
                    <div className="report-data-section">
                      <h3>{en.report.ipAddressing}</h3>
                      <div className="report-table-wrap">
                        <table>
                          <thead><tr><th>{en.report.device}</th><th>{en.report.interface}</th><th>{en.report.address}</th><th>{en.report.gateway}</th><th>{en.report.vlan}</th></tr></thead>
                          <tbody>{addressing.map((row, index) => (
                            <tr key={`${row.device}-${row.interface}-${index}`}>
                              <td>{row.device}</td><td>{row.interface}</td><td><code>{row.address}</code></td><td>{row.gateway || "—"}</td><td>{row.vlan || "—"}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}
                  {lab.plan.links.length ? (
                    <div className="report-data-section">
                      <h3>{en.report.connectionInventory}</h3>
                      <div className="report-table-wrap">
                        <table>
                          <thead><tr><th>{en.report.endpointA}</th><th>{en.report.port}</th><th>{en.report.endpointB}</th><th>{en.report.port}</th><th>{en.report.medium}</th></tr></thead>
                          <tbody>{lab.plan.links.map((link, index) => (
                            <tr key={`${link.device_a}-${link.device_b}-${index}`}>
                              <td>{link.device_a}</td><td><code>{link.port_a}</code></td><td>{link.device_b}</td><td><code>{link.port_b}</code></td><td>{link.cable}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}
                </section>
              ) : (
                <section className="report-section">
                  <div className="report-empty-plan">{en.report.noPlanAvailable}</div>
                </section>
              )}

              <section className="report-section">
                <div className="report-section-heading">
                  <span className="report-kicker">{en.report.design}</span>
                  <h2>{en.report.configurationSteps}</h2>
                </div>
                <ol className="report-walkthrough">
                  <li>
                    <div className="report-walkthrough-copy">
                      <strong>{en.report.topologyMap}</strong>
                      <p>{en.report.topologyStep}</p>
                    </div>
                    {topologyScreenshot ? (
                      <figure className="report-step-image">
                        {/* eslint-disable-next-line @next/next/no-img-element -- local artifact screenshot; dimensions are unknown */}
                        <img src={artifactSrc(lab.id, topologyScreenshot.file)} alt={en.report.topologyEvidence} />
                        <figcaption>{en.report.topologyEvidence}</figcaption>
                      </figure>
                    ) : <p className="report-evidence-missing">{en.report.topologyScreenshotMissing}</p>}
                  </li>
                  {configurations.map((configuration, index) => {
                    const screenshot = screenshots.find(
                      (artifact) =>
                        artifact.purpose === "configuration" &&
                        artifact.device === configuration.device,
                    );
                    return (
                      <li key={`${configuration.device}-${configuration.source}-${index}`}>
                        <div className="report-walkthrough-copy">
                          <strong>{configuration.device}</strong>
                          <p>
                            {configuration.source === "running"
                              ? en.report.appliedConfiguration
                              : en.report.generatedConfiguration}
                          </p>
                          {configuration.source === "generated" ? (
                            <span className="report-config-notice">{en.report.plannedConfigurationNotice}</span>
                          ) : null}
                        </div>
                        <pre className="report-device-config"><code>{configuration.source === "running" ? filterConfiguration(configuration.text) : configuration.text}</code></pre>
                        {configuration.source === "running" ? (
                          screenshot ? (
                            <figure className="report-step-image">
                              {/* eslint-disable-next-line @next/next/no-img-element -- local artifact screenshot; dimensions are unknown */}
                              <img src={artifactSrc(lab.id, screenshot.file)} alt={`${configuration.device} running configuration`} />
                              <figcaption>{configuration.device} · {en.report.appliedConfiguration}</figcaption>
                            </figure>
                          ) : (
                            <p className="report-evidence-missing">{en.report.configurationScreenshotMissing}</p>
                          )
                        ) : null}
                      </li>
                    );
                  })}
                  <li>
                    <div className="report-walkthrough-copy">
                      <strong>{en.report.pingMatrix}</strong>
                      <p>{en.report.connectivityStep}</p>
                    </div>
                    {assessment && assessment.pings.length ? (
                      <div className="report-table-wrap">
                        <table>
                          <thead><tr><th>{en.report.from}</th><th>{en.report.to}</th><th>{en.report.expected}</th><th>{en.report.result}</th><th>{en.report.evidence}</th></tr></thead>
                          <tbody>{assessment.pings.map((ping, index) => (
                            <tr key={`${ping.from}-${ping.target}-${index}`}>
                              <td>{ping.from}</td><td>{ping.target}</td><td>{ping.expected}</td><td>{ping.result}</td><td>{ping.detail}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                    ) : <p className="report-evidence-missing">{en.report.noConnectivityEvidence}</p>}
                    {connectivityPassed && connectivityScreenshot ? (
                      <figure className="report-step-image">
                        {/* eslint-disable-next-line @next/next/no-img-element -- local artifact screenshot; dimensions are unknown */}
                        <img src={artifactSrc(lab.id, connectivityScreenshot.file)} alt={en.report.pingEvidence} />
                        <figcaption>{en.report.pingEvidence}</figcaption>
                      </figure>
                    ) : null}
                  </li>
                  {!configurations.length ? (
                    <li><div className="report-walkthrough-copy"><p>{en.report.noConfigurations}</p></div></li>
                  ) : null}
                </ol>
              </section>

              {lab.notes.length || lab.error ? (
                <section className="report-section">
                  {lab.notes.length ? (
                    <div className="report-notes">
                      <h3>{en.report.notes}</h3>
                      <ul>{lab.notes.map((note, index) => <li key={`${index}-${note}`}>{note}</li>)}</ul>
                    </div>
                  ) : null}
                  {lab.error ? (
                    <div className="report-error"><strong>{en.report.runIssue}</strong><p>{lab.error}</p></div>
                  ) : null}
                </section>
              ) : null}

              {assessment && (assessment.stats.project || lab.artifacts.some((artifact) => !/\.(png|jpe?g|webp)$/i.test(artifact.file) && artifact.file !== "report.md" && !/\.pkt$/i.test(artifact.file))) ? (
                <section className="report-section report-attachments">
                  <div className="report-section-heading">
                    <span className="report-kicker">{en.report.evidence}</span>
                    <h2>{en.report.supportingFiles}</h2>
                  </div>
                  <ul className="report-artifact-list">
                    {assessment.stats.project ? (
                      <li>
                        <span>{en.report.canonicalPkt}</span>
                        <code>{assessment.stats.project.path} · {formatBytes(assessment.stats.project.bytes)}</code>
                      </li>
                    ) : null}
                    {lab.artifacts
                      .filter((artifact) => !/\.(png|jpe?g|webp)$/i.test(artifact.file) && artifact.file !== "report.md" && !/\.pkt$/i.test(artifact.file))
                      .map((artifact) => (
                        <li key={artifact.file}><span>{artifact.name}</span><code>{formatBytes(artifact.bytes)}</code></li>
                      ))}
                  </ul>
                </section>
              ) : null}

              <footer className="report-document-footer">
                <span>{PRODUCT_NAME}</span>
                <span>{en.report.footerNote}</span>
                <span>{lab.id}</span>
              </footer>
            </article>
          )}
        </div>
        <p className="report-pdf-hint">{en.report.pdfHint}</p>
      </div>
    </div>
  );
}
