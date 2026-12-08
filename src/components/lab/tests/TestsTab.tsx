"use client";

import { en } from "@/lib/i18n/en";
import { useLab } from "../lab-context";
import { assessLab } from "@/lib/lab/requirements";
import { COVERAGE_LABEL } from "@/lib/lab/status";

export function TestsTab() {
  const { lab } = useLab();
  if (!lab) return null;
  const assessment = assessLab(lab);
  const validation = lab.checks.validation;

  return (
    <div className="ws-content">
      <div className="ws-page">
        <h1 className="ws-page-heading">{en.workspace.tabs.tests}</h1>
        <p className="ws-summary">
          {assessment.summary.met} of {assessment.summary.total} {en.report.requirementsMet.toLowerCase()}.
        </p>

        <section className="ws-section">
          <h2 className="ws-section-title">
            <span>{en.report.coverage}</span>
            <span>{assessment.summary.met}/{assessment.summary.total}</span>
          </h2>
          <div className="ws-table-wrap">
            <table className="ws-table">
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
                      <span className="ws-result" data-state={entry.state}>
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
          <h2 className="ws-section-title">{en.report.pingMatrix}</h2>
          {assessment.pings.length === 0 ? (
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
              {en.report.noConnectivityEvidence}
            </p>
          ) : (
            <div className="ws-table-wrap">
              <table className="ws-table">
                <thead>
                  <tr>
                    <th>{en.report.from}</th>
                    <th>{en.report.to}</th>
                    <th>{en.report.expected}</th>
                    <th>{en.report.result}</th>
                    <th>{en.report.evidence}</th>
                  </tr>
                </thead>
                <tbody>
                  {assessment.pings.map((ping, index) => (
                    <tr key={`${ping.from}-${ping.target}-${index}`}>
                      <td>{ping.from}</td>
                      <td>{ping.target}</td>
                      <td>{ping.expected}</td>
                      <td>
                        <span className="ws-result" data-state={ping.result}>
                          {ping.result}
                        </span>
                      </td>
                      <td>{ping.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="ws-section">
          <h2 className="ws-section-title">{en.report.validation}</h2>
          {validation ? (
            <pre className="ws-code" style={{ maxHeight: 240 }}>
              {validation.text}
            </pre>
          ) : (
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
              {en.workspace.states.noPlanBody}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
