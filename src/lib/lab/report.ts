import type { Lab } from "./schema";
import { isNetworkDevice, planCounts } from "../plan/schema";
import { ipTable } from "../plan/ip";

function tableCell(value: string): string {
  return value.replace(/\r?\n/g, " ").replace(/\|/g, "\\|");
}

function connectivitySummary(text: string): string {
  return text.split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /CONNECTIVITY OK|Packets:\s*Sent\s*=/i.test(line))
    .join(" · ");
}

export function buildReport(lab: Lab): string {
  const screenshots = lab.artifacts.filter((artifact) =>
    /\.(png|jpe?g|webp)$/i.test(artifact.file),
  );
  const topologyScreenshot = screenshots.find((artifact) => artifact.purpose === "topology");
  const connectivityScreenshot = screenshots.find((artifact) => artifact.purpose === "connectivity");
  const runningDevices = new Set(
    lab.configurations.filter((configuration) => configuration.source === "running")
      .map((configuration) => configuration.device),
  );
  const configurations = lab.configurations.filter(
    (configuration) =>
      configuration.source === "running" || !runningDevices.has(configuration.device),
  );
  const lines: string[] = [];
  lines.push(`# ${lab.title}`);
  lines.push("");
  lines.push(`- Lab: \`${lab.id}\``);
  lines.push(`- Mode: ${lab.mode === "deploy" ? "Deploy" : "Plan only"}`);
  lines.push(`- Status: ${lab.status}`);
  lines.push(`- Generated: ${new Date().toISOString()}`);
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
  lines.push(lab.prompt.trim() || "_No request recorded._");
  lines.push("");
  if (lab.summary || lab.demo) {
    lines.push("## Executive summary");
    lines.push("");
    lines.push(
      lab.demo
        ? "Recorded demo data only. It illustrates the report flow; no live Packet Tracer operation was run for this session."
        : lab.summary?.trim() ?? "",
    );
    lines.push("");
  }

  if (lab.plan) {
    const counts = planCounts(lab.plan);
    lines.push("## Topology");
    lines.push("");
    lines.push(
      `${counts.devices} devices, ${counts.links} links, ${counts.vlans} VLANs.`,
    );
    lines.push("");
    lines.push("| Device | Model | Role | VLAN | Interfaces |");
    lines.push("|---|---|---|---|---|");
    for (const device of lab.plan.devices.filter(isNetworkDevice)) {
      const interfaces = Object.entries(device.interfaces ?? {})
        .map(([name, value]) => `${name} ${value}`)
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
        `| ${tableCell(row.device)} | ${tableCell(row.interface)} | ${tableCell(row.address)} | ${tableCell(row.gateway)} | ${row.vlan || "—"} |`,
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
          `| ${tableCell(link.device_a)} | ${tableCell(link.port_a)} | ${tableCell(link.device_b)} | ${tableCell(link.port_b)} | ${tableCell(link.cable)} |`,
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
    lines.push(configuration.text.trim());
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
  lines.push(`Result: **${connectivity ? (connectivity.ok ? "Passed" : "Failed") : "Not run"}**.`);
  if (connectivity?.ok) {
    const summary = connectivitySummary(connectivity.text);
    if (summary) lines.push("", summary);
    if (connectivityScreenshot) {
      lines.push("", `![Successful ping test](./artifacts/${encodeURIComponent(connectivityScreenshot.file)})`);
    } else {
      lines.push("", "_The ping passed, but no command-prompt screenshot was captured._");
    }
  } else {
    lines.push("", "_A successful ping screenshot was not captured._");
  }
  lines.push("");

  if (lab.notes.length > 0) {
    lines.push("## Notes");
    lines.push("");
    for (const note of lab.notes) lines.push(`- ${note}`);
    lines.push("");
  }

  const otherArtifacts = lab.artifacts.filter(
    (artifact) => !/\.(png|jpe?g|webp)$/i.test(artifact.file),
  );
  if (otherArtifacts.length > 0) {
    lines.push("## Supporting files");
    lines.push("");
    for (const artifact of otherArtifacts) {
      lines.push(`- ${artifact.name} (${artifact.bytes} bytes)`);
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
  lines.push("Generated by PacketPilot from saved lab data. Device configs and screenshots are included only when captured from tool results.");
  lines.push("");
  return lines.join("\n");
}
