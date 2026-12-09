/**
 * Formatting helpers shared by the workspace and the report.
 *
 * Every surface uses these so titles, dates, sizes, paths and interface names
 * never disagree and never leak machine-specific detail.
 */

const TITLE_LIMIT = 40;
const FALLBACK_TITLE = "Untitled lab";

function firstMeaningfulLine(input: string): string {
  const lines = input
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const promptLine = lines.find((line) => /^prompt\s*:/i.test(line));
  return promptLine ?? lines[0] ?? "";
}

/**
 * Turn a raw request or agent message into a short readable lab title.
 *
 * Strips markdown emphasis, heading marks, "Prompt:" prefixes and trailing
 * punctuation, then trims to a word boundary.
 */
export function cleanTitle(input: string): string {
  const raw = firstMeaningfulLine(input ?? "")
    .replace(/^#+\s*/, "")
    .replace(/[*_`~]/g, "")
    .replace(/^prompt\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s.:;,-]+$/, "");

  if (!raw) return FALLBACK_TITLE;
  if (raw.length <= TITLE_LIMIT) return raw;

  const cut = raw.slice(0, TITLE_LIMIT);
  const boundary = cut.lastIndexOf(" ");
  const shortened = (boundary > TITLE_LIMIT * 0.5 ? cut.slice(0, boundary) : cut)
    .replace(/[\s.:;,-]+$/, "");
  return `${shortened}…`;
}

/**
 * Collapse runs of the same non-empty line pasted several times in a row
 * (e.g. a heading copied from a PDF: "Assignment 1" three times). Display
 * only — the stored prompt is never rewritten.
 */
export function dedupeConsecutiveLines(input: string): string {
  const kept: string[] = [];
  let lastNonEmpty = "";
  for (const line of (input ?? "").replace(/\r\n/g, "\n").split("\n")) {
    const key = line.trim();
    if (key && key === lastNonEmpty) {
      // Drop the repeat and the blank lines that separated it from the first.
      while (kept.length > 0 && kept[kept.length - 1].trim() === "") kept.pop();
      continue;
    }
    kept.push(line);
    if (key) lastNonEmpty = key;
  }
  return kept.join("\n").trim();
}

/**
 * Never show an absolute machine path. Keeps a project-relative `data/...`
 * path intact and reduces anything else to its final segment.
 */
export function relativePath(input: string): string {
  const normalized = (input ?? "").replace(/\\/g, "/").replace(/^file:\/\//, "");
  const dataIndex = normalized.search(/(^|\/)data\//);
  if (dataIndex >= 0) {
    return normalized.slice(dataIndex).replace(/^\/+/, "");
  }
  if (!normalized.startsWith("/") && !/^[a-zA-Z]:\//.test(normalized)) {
    return normalized;
  }
  return normalized.split("/").filter(Boolean).pop() ?? normalized;
}

/** Human-readable size, stable between the app and the report. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 bytes";
  if (bytes < 1024) return `${Math.round(bytes)} bytes`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** ISO date and time in UTC, e.g. `2026-12-08 12:47 UTC`. */
export function formatDate(at: number | string | Date): string {
  const date = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(date.getTime())) return "unknown time";
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** ISO calendar date in UTC, e.g. `2026-12-08`. */
export function formatDay(at: number | string | Date): string {
  const date = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(date.getTime())) return "unknown date";
  return date.toISOString().slice(0, 10);
}

/** Short relative time for lab lists, e.g. `just now`, `12 min ago`, `3 d ago`. */
export function relativeTime(at: number, now: number = Date.now()): string {
  const delta = now - at;
  if (!Number.isFinite(delta)) return "";
  if (delta < 60_000) return "just now";
  const minutes = Math.floor(delta / 60_000);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} d ago`;
  return formatDay(at);
}

const INTERFACE_PREFIXES: Array<[RegExp, string]> = [
  [/^TenGigabitEthernet/i, "Te"],
  [/^GigabitEthernet/i, "Gi"],
  [/^FastEthernet/i, "Fa"],
  [/^Ethernet/i, "Eth"],
  [/^Serial/i, "Se"],
  [/^Port-channel/i, "Po"],
  [/^Loopback/i, "Lo"],
  [/^ManagementEthernet/i, "Mgmt"],
];

/** `GigabitEthernet0/0` -> `Gi0/0`. Unknown names are returned unchanged. */
export function shortInterface(name: string): string {
  const value = (name ?? "").trim();
  if (!value) return "";
  for (const [pattern, prefix] of INTERFACE_PREFIXES) {
    if (pattern.test(value)) return value.replace(pattern, prefix);
  }
  return value;
}
