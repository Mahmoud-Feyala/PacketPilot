/**
 * Pure helpers for the Tests tab: turning a stored ping detail and a raw
 * validation blob into numbers and a graph a human can read at a glance.
 *
 * Nothing here invents evidence. Unparseable input returns nulls/empty lists
 * and the UI falls back to the recorded text.
 */
import type { PingRow } from "../lab/requirements";

export type PingCounts = { sent: number; received: number; lossPct: number | null };

/** "3 of 4 replies, 25% loss" -> { sent: 4, received: 3, lossPct: 25 }. */
export function parsePingDetail(detail: string): PingCounts | null {
  const match = /(\d+)\s+of\s+(\d+)\s+replies/i.exec(detail ?? "");
  if (!match) return null;
  const loss = /(\d+)%\s*loss/i.exec(detail ?? "");
  const received = Number(match[1]);
  const sent = Number(match[2]);
  return {
    sent,
    received,
    lossPct: loss ? Number(loss[1]) : sent > 0 ? Math.round(((sent - received) / sent) * 100) : null,
  };
}

/** "PC5 (192.168.1.2)" -> { device: "PC5", address: "192.168.1.2" }. */
export function splitTarget(target: string): { device: string; address: string | null } {
  const match = /^([^(]+?)\s*\(([^)]+)\)\s*$/.exec((target ?? "").trim());
  if (!match) return { device: (target ?? "").trim(), address: null };
  return { device: match[1].trim(), address: match[2].trim() };
}

export type ParsedValidation = {
  isJson: boolean;
  valid: boolean | null;
  errorCount: number;
  warningCount: number;
  errors: string[];
  warnings: string[];
  summary: string | null;
};

function stringifyEntries(entries: unknown): string[] {
  if (!Array.isArray(entries)) return [];
  return entries.map((entry) => {
    if (typeof entry === "string") return entry;
    if (entry && typeof entry === "object") {
      const object = entry as Record<string, unknown>;
      const text = object.message ?? object.text ?? object.summary ?? object.code;
      if (typeof text === "string" && text) return text;
    }
    return JSON.stringify(entry);
  });
}

/**
 * The validation check stores the tool's raw JSON ("Valid plan. No errors…").
 * Parse it into counts and lists; anything else stays plain text.
 */
export function parseValidation(text: string): ParsedValidation {
  const fallback: ParsedValidation = {
    isJson: false,
    valid: null,
    errorCount: 0,
    warningCount: 0,
    errors: [],
    warnings: [],
    summary: null,
  };
  const trimmed = (text ?? "").trim();
  if (!trimmed) return fallback;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return fallback;
    const errors = stringifyEntries(parsed.errors);
    const warnings = stringifyEntries(parsed.warnings);
    const errorCount = typeof parsed.error_count === "number" ? parsed.error_count : errors.length;
    const warningCount =
      typeof parsed.warning_count === "number" ? parsed.warning_count : warnings.length;
    return {
      isJson: true,
      valid: typeof parsed.valid === "boolean" ? parsed.valid : errorCount === 0,
      errorCount,
      warningCount,
      errors,
      warnings,
      summary: typeof parsed.summary === "string" ? parsed.summary : null,
    };
  } catch {
    return fallback;
  }
}

/** Pretty version of the raw validation output for the collapsed raw view. */
export function formatValidationRaw(text: string): string {
  const trimmed = (text ?? "").trim();
  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2);
  } catch {
    return text ?? "";
  }
}

export type TestGraphNode = { name: string; address: string | null; x: number; y: number };

export type TestGraphEdge = {
  from: string;
  to: string;
  result: PingRow["result"];
  detail: string;
  counts: PingCounts | null;
  /** Perpendicular curve offset so reverse-direction pings don't overlap. */
  curve: number;
  selfLoop: boolean;
};

export type TestGraph = { nodes: TestGraphNode[]; edges: TestGraphEdge[]; width: number; height: number };

const WIDTH = 640;
const HEIGHT = 240;
const CX = WIDTH / 2;
const CY = HEIGHT / 2;
const RX = 235;
const RY = 78;

/** Devices on an ellipse, edges curved apart when both directions were pinged. */
export function buildTestGraph(pings: PingRow[]): TestGraph {
  const addresses = new Map<string, string | null>();
  const order: string[] = [];
  const note = (name: string, address: string | null) => {
    if (!name) return;
    if (!order.includes(name)) order.push(name);
    if (address && !addresses.get(name)) addresses.set(name, address);
  };
  for (const ping of pings) {
    note(ping.from, null);
    const target = splitTarget(ping.target);
    note(target.device, target.address);
  }

  const nodes: TestGraphNode[] = order.map((name, index) => {
    if (order.length === 1) return { name, address: addresses.get(name) ?? null, x: CX, y: CY };
    const angle = (index / order.length) * Math.PI * 2 - Math.PI / 2;
    return {
      name,
      address: addresses.get(name) ?? null,
      x: Math.round(CX + RX * Math.cos(angle)),
      y: Math.round(CY + RY * Math.sin(angle)),
    };
  });

  const pairCounts = new Map<string, number>();
  for (const ping of pings) {
    const to = splitTarget(ping.target).device;
    const key = [ping.from, to].sort().join("↔");
    pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
  }
  const pairSeen = new Map<string, number>();

  const edges: TestGraphEdge[] = pings.map((ping) => {
    const toDevice = splitTarget(ping.target).device;
    const key = [ping.from, toDevice].sort().join("↔");
    const seen = pairSeen.get(key) ?? 0;
    pairSeen.set(key, seen + 1);
    const total = pairCounts.get(key) ?? 1;
    return {
      from: ping.from,
      to: toDevice,
      result: ping.result,
      detail: ping.detail,
      counts: parsePingDetail(ping.detail),
      curve: total > 1 ? (seen - (total - 1) / 2) * 36 : 0,
      selfLoop: ping.from === toDevice,
    };
  });

  return { nodes, edges, width: WIDTH, height: HEIGHT };
}

/** Quadratic-bezier path (or a loop above the node for a self-ping). */
export function edgePath(edge: TestGraphEdge, nodes: TestGraphNode[]): string {
  const from = nodes.find((node) => node.name === edge.from);
  const to = nodes.find((node) => node.name === edge.to);
  if (!from || !to) return "";
  if (edge.selfLoop) {
    return `M ${from.x - 26} ${from.y - 14} C ${from.x - 44} ${from.y - 58}, ${from.x + 44} ${from.y - 58}, ${from.x + 26} ${from.y - 14}`;
  }
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const controlX = midX + (-dy / length) * edge.curve;
  const controlY = midY + (dx / length) * edge.curve;
  return `M ${from.x} ${from.y} Q ${controlX} ${controlY} ${to.x} ${to.y}`;
}
