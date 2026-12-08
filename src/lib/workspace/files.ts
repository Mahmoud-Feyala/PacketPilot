import type { Lab } from "../lab/schema";
import { filterConfiguration, preferredConfigurations } from "../lab/requirements";

/** Trigger a browser download for text the UI already holds. */
export function downloadText(filename: string, text: string, type: string): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const PREAMBLE = [
  /^building configuration\.\.\.$/i,
  /^current configuration\s*:/i,
  /^version \d/i,
  /^service timestamps/i,
  /^no service timestamps/i,
  /^no service password-encryption$/i,
  /^!$/,
];

/**
 * Drop the boilerplate IOS prints before the real configuration, so the card
 * shows interfaces and addresses instead of 99 lines of banner.
 */
export function compactConfiguration(text: string): string {
  const lines = (text ?? "").replace(/\r\n/g, "\n").split("\n");
  let start = 0;
  while (
    start < lines.length &&
    (lines[start].trim() === "" || PREAMBLE.some((rule) => rule.test(lines[start].trim())))
  ) {
    start += 1;
  }
  return lines.slice(start).join("\n").replace(/\s+$/, "");
}

/** The configuration a device actually printed, ready for display or export. */
export function configurationText(
  configuration: Lab["configurations"][number],
): string {
  return configuration.source === "running"
    ? compactConfiguration(filterConfiguration(configuration.text))
    : configuration.text.trim();
}

/** One text file with every device configuration, in the order the lab shows. */
export function configPackage(lab: Lab): string {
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
      configurationText(configuration),
      "",
    );
  }
  return parts.join("\n");
}
