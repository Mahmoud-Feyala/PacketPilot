import type { Lab } from "./schema";
import { isNetworkDevice } from "../plan/schema";
import { ipTable } from "../plan/ip";
import { dedupeConsecutiveLines, formatBytes, formatDate, relativePath, shortInterface } from "./format";
import { COVERAGE_LABEL } from "./status";
import {
  assessLab,
  canonicalProject,
  derivedConnectivityOk,
  preferredConfigurations,
  type CoverageEntry,
} from "./requirements";
import { configurationText } from "../workspace/files";

function tableCell(value: string): string {
  return value.replace(/\r?\n/g, " ").replace(/\|/g, "\\|");
}

function coverageLabel(state: CoverageEntry["state"]): string {
  return COVERAGE_LABEL[state];
}

function screenshotsOf(lab: Lab) {
  return lab.artifacts.filter((artifact) => /\.(png|jpe?g|webp)$/i.test(artifact.file));
}

export function buildReport(lab: Lab): string {
  const assessment = assessLab(lab);
  const project = canonicalProject(lab);
  const screenshots = screenshotsOf(lab);
  const topologyScreenshot = screenshots.find((artifact) => artifact.purpose === "topology");
  const connectivityScreenshot = screenshots.find((artifact) => artifact.purpose === "connectivity");
  const configurations = preferredConfigurations(lab);
  const lines: string[] = [];

  lines.push(`# ${assessment.title}`);
  lines.push("");
  lines.push(`- Lab: \`${lab.id}\``);
  lines.push(`- Mode: ${lab.mode === "deploy" ? "Deploy" : "Plan only"}`);
  lines.push(`- Result: **${assessment.healthLabel}**`);
  lines.push(
    `- Requirements: ${assessment.summary.met} of ${assessment.summary.total} met` +
      (assessment.summary.partial > 0 ? `, ${assessment.summary.partial} partial` : "") +
      (assessment.summary.notMet > 0 ? `, ${assessment.summary.notMet} not met` : "") +
      (assessment.summary.unknown > 0 ? `, ${assessment.summary.unknown} not verified` : ""),
  );
  lines.push(`- Generated: ${formatDate(Date.now())}`);
  if (project) {
    lines.push(`- Project file: \`${project.path}\` (${formatBytes(project.bytes)})`);
  }
  if (lab.demo) {
    lines.push("- Source: recorded demo");
    lines.push("");
    lines.push(
      "> Recorded demo data — this is a saved example, not a live Packet Tracer deployment from this session.",
    );
  }
  lines.push("");
  lines.push("## Request");
  lines.push("");
  lines.push(dedupeConsecutiveLines(lab.prompt) || "_No request recorded._");
  lines.push("");
  lines.push("## Executive summary");
  lines.push("");
  lines.push(assessment.solution);
  lines.push("");

  if (assessment.coverage.length > 0) {
    lines.push("## Requirement coverage");
    lines.push("");
    lines.push("| Requirement | Result | Evidence |");
    lines.push("|---|---|---|");
    for (const entry of assessment.coverage) {
      lines.push(
        `| ${tableCell(entry.text)} | ${coverageLabel(entry.state)} | ${tableCell(entry.evidence)} |`,
      );
    }
    lines.push("");
  }

  if (assessment.deviations.length > 0) {
    lines.push("## Deviations from the request");
    lines.push("");
    for (const deviation of assessment.deviations) {
      lines.push(`- **${tableCell(deviation.title)}** — ${tableCell(deviation.detail)}`);
    }
    lines.push("");
  }

  if (lab.plan) {
    lines.push("## Topology");
    lines.push("");
    lines.push(
      `${assessment.stats.devices} devices, ${assessment.stats.links} links, ${assessment.stats.vlans} VLANs.`,
    );
    lines.push("");
    lines.push("| Device | Model | Role | VLAN | Interfaces |");
    lines.push("|---|---|---|---|---|");
    for (const device of lab.plan.devices.filter(isNetworkDevice)) {
      const interfaces = Object.entries(device.interfaces ?? {})
        .map(([name, value]) => `${shortInterface(name)} ${value}`)
        .join("; ");
      lines.push(
        `| ${tableCell(device.name)} | ${tableCell(device.model)} | ${tableCell(device.role || device.category)} | ${device.vlan || "—"} | ${tableCell(interfaces || "—")} |`,
      );
    }
    lines.push("");
    lines.push("## Addressing");
    lines.push("");
    lines.push("| Device | Interface | Address | Gateway | VLAN |");
    lines.push("|---|---|---|---|---|");
    for (const row of ipTable(lab.plan)) {
      lines.push(
        `| ${tableCell(row.device)} | ${tableCell(shortInterface(row.interface))} | ${tableCell(row.address)} | ${tableCell(row.gateway)} | ${row.vlan || "—"} |`,
      );
    }
    lines.push("");
    if (lab.plan.links.length > 0) {
      lines.push("## Links");
      lines.push("");
      lines.push("| A | Port | B | Port | Cable |");
      lines.push("|---|---|---|---|---|");
      for (const link of lab.plan.links) {
        lines.push(
          `| ${tableCell(link.device_a)} | ${tableCell(shortInterface(link.port_a))} | ${tableCell(link.device_b)} | ${tableCell(shortInterface(link.port_b))} | ${tableCell(link.cable)} |`,
        );
      }
      lines.push("");
    }
  } else {
    lines.push("## Topology");
    lines.push("");
    lines.push("_No validated plan was produced._");
    lines.push("");
  }

  lines.push("## Step-by-step configuration");
  lines.push("");
  lines.push("### 1. Review the topology");
  lines.push("");
  lines.push(
    lab.plan
      ? "Review the device inventory, IP addressing table, and physical links above."
      : "_No topology plan was saved for this run._",
  );
  lines.push("");
  if (topologyScreenshot) {
    lines.push(`![Packet Tracer topology](./artifacts/${encodeURIComponent(topologyScreenshot.file)})`);
    lines.push("");
  } else {
    lines.push("_No Packet Tracer topology screenshot was captured._");
    lines.push("");
  }

  let step = 2;
  for (const configuration of configurations) {
    lines.push(`### ${step}. ${tableCell(configuration.device)} configuration`);
    lines.push("");
    lines.push(
      configuration.source === "running"
        ? "Captured from the device's running configuration after deployment."
        : "Generated reference only; it was not applied to a Packet Tracer device.",
    );
    lines.push("");
    lines.push("```text");
    lines.push(configurationText(configuration));
    lines.push("```");
    lines.push("");
    const configurationScreenshot = screenshots.find(
      (artifact) =>
        artifact.purpose === "configuration" &&
        artifact.device === configuration.device,
    );
    if (configuration.source === "running" && configurationScreenshot) {
      lines.push(`![${tableCell(configuration.device)} running configuration](./artifacts/${encodeURIComponent(configurationScreenshot.file)})`);
      lines.push("");
    } else if (configuration.source === "running") {
      lines.push("_No console screenshot was captured for this device._");
      lines.push("");
    }
    step += 1;
  }
  if (!configurations.length) {
    lines.push(`### ${step}. Device configurations`);
    lines.push("");
    lines.push("_No device configuration output was captured for this run._");
    lines.push("");
    step += 1;
  }

  lines.push(`### ${step}. Verify connectivity`);
  lines.push("");
  const connectivity = lab.checks.connectivity;
  const connectivityPassed = connectivity !== undefined && derivedConnectivityOk(lab) === true;
  lines.push(`Result: **${connectivity ? (connectivityPassed ? "Passed" : "Failed") : "Not run"}**.`);
  lines.push("");
  if (assessment.pings.length > 0) {
    lines.push("| From | To | Expected | Result | Evidence |");
    lines.push("|---|---|---|---|---|");
    for (const ping of assessment.pings) {
      lines.push(
        `| ${tableCell(ping.from)} | ${tableCell(ping.target)} | ${tableCell(ping.expected)} | ${ping.result} | ${tableCell(ping.detail)} |`,
      );
    }
    lines.push("");
  } else {
    lines.push("_No ping was requested by the plan and none was recorded._");
    lines.push("");
  }
  if (connectivityPassed && connectivityScreenshot) {
    lines.push(`![Successful ping test](./artifacts/${encodeURIComponent(connectivityScreenshot.file)})`);
    lines.push("");
  } else if (connectivityPassed) {
    lines.push("_The ping passed, but no command-prompt screenshot was captured._");
    lines.push("");
  }
  const rawConnectivity = (connectivity?.text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /CONNECTIVITY OK|PARTIAL CONNECTIVITY|Packets:\s*Sent\s*=/i.test(line))
    .join(" · ");
  if (rawConnectivity) {
    lines.push(`Recorded result: ${rawConnectivity}`);
    lines.push("");
  }

  if (lab.notes.length > 0) {
    lines.push("## Notes");
    lines.push("");
    for (const note of lab.notes) lines.push(`- ${note}`);
    lines.push("");
  }

  const otherArtifacts = lab.artifacts.filter(
    (artifact) =>
      !/\.(png|jpe?g|webp)$/i.test(artifact.file) &&
      artifact.file !== "report.md" &&
      !/\.pkt$/i.test(artifact.file),
  );
  if (project || otherArtifacts.length > 0) {
    lines.push("## Supporting files");
    lines.push("");
    if (project) {
      lines.push(
        `- \`${relativePath(project.path)}\` — Packet Tracer project (${formatBytes(project.bytes)}). One canonical copy is kept with the lab.`,
      );
    }
    for (const artifact of otherArtifacts) {
      lines.push(`- ${artifact.name} (${formatBytes(artifact.bytes)})`);
    }
    lines.push("");
  }

  if (lab.error) {
    lines.push("## Error");
    lines.push("");
    lines.push(lab.error);
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  lines.push(
    "Generated by PacketPilot from saved lab data. Requirement coverage, deviations, device configs and screenshots are included only when the saved plan, checks or tool results support them.",
  );
  lines.push("");
  return lines.join("\n");
}
