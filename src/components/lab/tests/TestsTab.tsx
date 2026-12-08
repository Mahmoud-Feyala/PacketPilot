"use client";

import { Play } from "lucide-react";
import { en } from "@/lib/i18n/en";
import { useLab } from "../lab-context";
import { assessLab } from "@/lib/lab/requirements";
import { COVERAGE_LABEL } from "@/lib/lab/status";
import { useBridge } from "@/lib/workspace/use-bridge";

export function TestsTab() {
  const { lab, running, run } = useLab();
  const bridge = useBridge();
  if (!lab) return null;
  const assessment = assessLab(lab);
  const validation = lab.checks.validation;
  const canRun = !running && bridge.state === "ready";

  return (
    <div className="ws-content">
      <div className="ws-page">
        <div className="ws-tests-head">
          <div>
            <h1 className="ws-page-heading">{en.workspace.tabs.tests}</h1>
            <p className="ws-tests-lead">
              {assessment.summary.met} of {assessment.summary.total}{" "}
              {en.report.requirementsMet.toLowerCase()}.
            </p>
          </div>
          <button
            type="button"
            className="ws-btn"
            data-variant="primary"
            disabled={!canRun}
            title={canRun ? en.workspace.tests.runHint : en.workspace.tests.notConnected}
            onClick={() => void run(lab.mode)}
          >
            <Play size={13} />
            {running ? en.workspace.tests.running : en.workspace.tests.run}
          </button>
        </div>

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
            <p className="ws-note">{en.workspace.tests.noPings}</p>
          ) : (
            <div className="ws-table-wrap">
              <table className="ws-table">
                <caption className="ws-visually-hidden">{en.report.pingMatrix}</caption>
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
            <p className="ws-note">{en.workspace.states.noPlanBody}</p>
          )}
        </section>
      </div>
    </div>
  );
}
