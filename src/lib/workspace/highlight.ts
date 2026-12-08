/**
 * Small Cisco IOS colourer for the configuration viewer. It is intentionally a
 * tokenizer, not a parser: the goal is to make a config scannable (interfaces,
 * addresses, keywords) without pretending to understand IOS.
 */
export type IosToken = {
  text: string;
  kind: "plain" | "keyword" | "interface" | "address" | "number" | "comment" | "separator";
};

const KEYWORDS = new Set([
  "address",
  "access",
  "auto",
  "brief",
  "configure",
  "copy",
  "description",
  "duplex",
  "enable",
  "end",
  "exit",
  "hostname",
  "interface",
  "ip",
  "mask",
  "mode",
  "network",
  "no",
  "password-encryption",
  "portfast",
  "range",
  "router",
  "running-config",
  "service",
  "shutdown",
  "speed",
  "spanning-tree",
  "startup-config",
  "static",
  "switchport",
  "terminal",
  "timestamps",
  "version",
  "vlan",
]);

const INTERFACE = /^(?:FastEthernet|GigabitEthernet|Ethernet|Serial|TenGigabitEthernet|Vlan|Loopback|Fa|Gi|Se)\d[\w/.:-]*$/i;
const ADDRESS = /^\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?$/;
const NUMBER = /^\d+$/;

function classify(word: string): IosToken["kind"] {
  if (ADDRESS.test(word)) return "address";
  if (INTERFACE.test(word)) return "interface";
  if (KEYWORDS.has(word.toLowerCase())) return "keyword";
  if (NUMBER.test(word)) return "number";
  return "plain";
}

/** One configuration line as coloured tokens, whitespace preserved. */
export function highlightIosLine(line: string): IosToken[] {
  const trimmed = line.trim();

  if (!trimmed) return [{ text: line, kind: "plain" }];
  if (trimmed === "!") return [{ text: line, kind: "separator" }];
  if (trimmed.startsWith("!") || trimmed.startsWith("#")) {
    return [{ text: line, kind: "comment" }];
  }

  const tokens: IosToken[] = [];
  for (const part of line.split(/(\s+)/)) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      tokens.push({ text: part, kind: "plain" });
      continue;
    }
    tokens.push({ text: part, kind: classify(part) });
  }
  return tokens;
}

/** The whole configuration, line by line, for a `<pre>`-shaped renderer. */
export function highlightIos(text: string): IosToken[][] {
  return (text ?? "").replace(/\r\n/g, "\n").split("\n").map(highlightIosLine);
}

/** How many lines a configuration really has, ignoring a trailing blank. */
export function countConfigLines(text: string): number {
  const lines = (text ?? "").replace(/\r\n/g, "\n").replace(/\s+$/, "").split("\n");
  return lines.length;
}
