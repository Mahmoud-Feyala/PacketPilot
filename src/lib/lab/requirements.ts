/**
 * Deterministic "what did the request ask for, and what does the saved lab
 * actually prove" helpers.
 *
 * Everything here is derived from the saved lab: the user prompt, the plan, the
 * recorded checks and the imported artifacts. No sentence from the agent's own
 * summary is reused, so the report cannot repeat a claim that no tool made.
 */
import { capabilityReason } from "../capabilities";
import { duplicateAddresses, executedTargetMatches, ipTable, parseCidr } from "../plan/ip";
import { isNetworkDevice, type Plan } from "../plan/schema";
import type { Check, Lab } from "./schema";
import type { CoverageState, LabHealth } from "./status";
import { LAB_HEALTH_LABEL, coverageSummary, labStatus } from "./status";
import { cleanTitle } from "./format";
import { pingPassed } from "./ping";
import { intToIpv4 } from "../plan/ip";

export type DeviceKind = "router" | "switch" | "server" | "pc" | "laptop" | "accesspoint" | "printer";

const KIND_LABEL: Record<DeviceKind, string> = {
  router: "router",
  switch: "switch",
  server: "server",
  pc: "desktop computer",
  laptop: "laptop",
  accesspoint: "wireless access point",
  printer: "network printer",
};

function plural(kind: DeviceKind): string {
  if (kind === "switch") return "switches";
  if (kind === "accesspoint") return "wireless access points";
  if (kind === "pc") return "desktop computers";
  return `${KIND_LABEL[kind]}s`;
}

export type CoverageEntry = {
  id: string;
  text: string;
  state: CoverageState;
  evidence: string;
};

export type Deviation = { title: string; detail: string };

export type PingRow = {
  from: string;
  target: string;
  expected: string;
  result: "Passed" | "Failed" | "Not run";
  detail: string;
};

export type LabStats = {
  devices: number;
  links: number;
  vlans: number;
  endpoints: number;
  configurations: number;
  evidenceFiles: number;
  project: { file: string; path: string; bytes: number } | null;
};

export type LabAssessment = {
  title: string;
  health: LabHealth;
  healthLabel: string;
  coverage: CoverageEntry[];
  summary: { total: number; met: number; partial: number; notMet: number; unknown: number };
  deviations: Deviation[];
  pings: PingRow[];
  stats: LabStats;
  solution: string;
};

const REQUEST_TYPE = new Map<DeviceKind, RegExp>([
  ["accesspoint", /(\d+)\s+(?:x\s+)?(?:wireless\s+access\s+points?|access\s+points?|waps?)\b/i],
  ["printer", /(\d+)\s+(?:x\s+)?(?:network\s+printers?|printers?)\b/i],
  ["router", /(\d+)\s+(?:x\s+)?routers?\b/i],
  ["switch", /(\d+)\s+(?:x\s+)?switches?\b/i],
  ["server", /(\d+)\s+(?:x\s+)?servers?\b/i],
  ["laptop", /(\d+)\s+(?:x\s+)?laptops?\b/i],
  ["pc", /(\d+)\s+(?:x\s+)?(?:desktop\s+computers?|desktops?|pcs?|computers?)\b/i],
]);

const KIND_ORDER: DeviceKind[] = ["router", "switch", "server", "pc", "laptop", "accesspoint", "printer"];

function deviceKind(device: { category?: string; model?: string }): DeviceKind | null {
  const category = (device.category ?? "").toLowerCase();
  const model = (device.model ?? "").toLowerCase();
  if (/printer/.test(category) || /printer/.test(model)) return "printer";
  if (/access\s*point|wireless|\bap\b/.test(category)) return "accesspoint";
  if (/router/.test(category)) return "router";
  if (/switch/.test(category)) return "switch";
  if (/laptop/.test(category)) return "laptop";
  if (/server/.test(category)) return "server";
  if (/^pc$|computer|desktop/.test(category)) return "pc";
  return null;
}

function planDevices(plan: Plan | null): Array<{ name: string; kind: DeviceKind | null; wireless: boolean; planDevice: Plan["devices"][number] }> {
  if (!plan) return [];
  return plan.devices.filter(isNetworkDevice).map((device) => ({
    name: device.name,
    kind: deviceKind(device),
    wireless: device.wireless === true,
    planDevice: device,
  }));
}

export type RequestedDevice = { kind: DeviceKind; count: number; wireless: boolean };

/** Device counts stated in the request, with the wireless hint for laptops. */
export function parseRequestedDevices(prompt: string): RequestedDevice[] {
  const found = new Map<DeviceKind, RequestedDevice>();
  for (const line of (prompt ?? "").split(/\r?\n/)) {
    for (const kind of KIND_ORDER) {
      const match = REQUEST_TYPE.get(kind)?.exec(line);
      if (!match) continue;
      const count = Number(match[1]);
      if (!Number.isFinite(count) || count <= 0) continue;
      const wireless = kind === "laptop" && /wi-?fi|wireless/i.test(line);
      const previous = found.get(kind);
      found.set(kind, {
        kind,
        count: Math.max(count, previous?.count ?? 0),
        wireless: wireless || previous?.wireless === true,
      });
    }
  }
  return KIND_ORDER.filter((kind) => found.has(kind)).map((kind) => found.get(kind)!);
}

/** Numbered requirements under a "Requirements:" heading, in order. */
export function parseNumberedRequirements(prompt: string): string[] {
  const lines = (prompt ?? "").replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((line) => /^\s*(?:\*\*)?requirements?\s*:?\s*(?:\*\*)?\s*$/i.test(line));
  if (start < 0) return [];
  const items: string[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    const match = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    if (match) {
      items.push(match[1].replace(/\*\*/g, "").trim());
      continue;
    }
    if (!line.trim() && items.length > 0) break;
    if (items.length > 0 && !line.trim()) break;
  }
  return items;
}

export function requestedDepartments(prompt: string): boolean {
  return /\bdepartments?\b/i.test(prompt ?? "");
}

/** Secrets-free check that end hosts sit on more than one IPv4 network. */
function endHostNetworks(plan: Plan | null): Set<number> {
  const networks = new Set<number>();
  for (const device of planDevices(plan)) {
    if (!device.kind || !["pc", "laptop", "server"].includes(device.kind)) continue;
    for (const value of Object.values(device.planDevice.interfaces ?? {})) {
      const parsed = parseCidr(value);
      if (parsed) networks.add(parsed.network);
    }
  }
  return networks;
}

function wirelessLaptopCount(plan: Plan | null): number {
  return planDevices(plan).filter((device) => device.kind === "laptop" && device.wireless).length;
}

function serverServiceEvidence(lab: Lab): string | null {
  for (const configuration of lab.configurations) {
    if (!/srv|server/i.test(configuration.device)) continue;
    if (/ip http server|ip dns server|service dhcp|ip dhcp pool/i.test(configuration.text)) {
      return `${configuration.device} configuration mentions a server service.`;
    }
  }
  return null;
}

/** The one project file this lab owns, as a project-relative path. */
export function canonicalProject(lab: Lab): LabStats["project"] {
  const artifact = lab.artifacts.find((item) => /\.pkt$/i.test(item.file));
  if (!artifact) return null;
  return {
    file: artifact.file,
    path: `data/labs/${lab.id}/artifacts/${artifact.file}`,
    bytes: artifact.bytes,
  };
}

/** Strip the CLI transcript preamble, keep the configuration the device printed. */
export function filterConfiguration(text: string): string {
  const normalized = (text ?? "").replace(/\r\n/g, "\n").trim();
  const lines = normalized.split("\n");
  const start = lines.findIndex((line) =>
    /^(building configuration\.\.\.|current configuration\s*:)/i.test(line.trim()),
  );
  if (start > 0) return lines.slice(start).join("\n").trim();
  return normalized;
}

/** Configurations the report should show: running wins, generated only as a gap fill. */
export function preferredConfigurations(lab: Lab) {
  const running = new Set(
    lab.configurations.filter((item) => item.source === "running").map((item) => item.device),
  );
  return lab.configurations.filter(
    (item) => item.source === "running" || !running.has(item.device),
  );
}

export function labStats(lab: Lab): LabStats {
  const plan = lab.plan;
  return {
    devices: plan ? planDevices(plan).length : 0,
    links: plan?.links.length ?? 0,
    vlans: plan ? new Set(planDevices(plan).map((d) => d.planDevice.vlan).filter((v) => v > 0)).size : 0,
    endpoints: plan ? ipTable(plan).length : 0,
    configurations: preferredConfigurations(lab).length,
    evidenceFiles: lab.artifacts.filter((artifact) => artifact.file !== "report.md").length,
    project: canonicalProject(lab),
  };
}

type ExecutedPing = { from: string; target: string; detail: string; ok: boolean };

function parseExecutedPingsFromCheck(check: Check): ExecutedPing[] {
  if (!check.text) return [];
  const headers = [...check.text.matchAll(/([A-Za-z0-9_.-]+)\s*(?:→|->)\s*([A-Za-z0-9_.:/-]+)/g)];
  return headers.map((match, index) => {
    const block = check.text.slice(
      match.index ?? 0,
      headers[index + 1]?.index ?? check.text.length,
    );
    const target = match[2].replace(/[:;,.]+$/, "");
    const packets = /Sent\s*=\s*(\d+),\s*Received\s*=\s*(\d+)/i.exec(block);
    const loss = /(\d+)%\s*loss/i.exec(block);
    const detail = packets
      ? `${packets[1] === "0" ? "0" : packets[2]} of ${packets[1]} replies${loss ? `, ${loss[1]}% loss` : ""}`
      : block.trim().split(/\r?\n/).find((part) => part.trim()) ?? "";
    // Re-derive the verdict from the packet counts when they are recorded:
    // a lab saved under the old strict rule has ok:false on a 3-of-4 ping,
    // but 3 replies still prove the path (see lab/ping).
    return { from: match[1], target, detail, ok: pingPassed(block) ?? check.ok };
  });
}

/**
 * Every ping that was actually executed: the structured per-ping checks when
 * recorded, otherwise the (possibly multi-ping) connectivity text of older
 * labs. A header-shaped line inside prose is not expected here — these texts
 * come from pt_verify_connectivity, whose first line is the ping header.
 */
function parseExecutedPings(lab: Lab): ExecutedPing[] {
  const checks = lab.checks.pings?.length
    ? lab.checks.pings
    : lab.checks.connectivity
      ? [lab.checks.connectivity]
      : [];
  return checks.flatMap(parseExecutedPingsFromCheck);
}

/** Ping validations the saved plan asked for, in plan order. */
function requestedPingChecks(lab: Lab): Array<{ from: string; target: string; expected: string }> {
  const planValidations = Array.isArray(lab.plan?.validations) ? lab.plan!.validations : [];
  const requested: Array<{ from: string; target: string; expected: string }> = [];
  for (const raw of planValidations) {
    const validation = raw as Record<string, unknown>;
    if (validation?.check_type !== "ping") continue;
    const from = String(validation.from_device ?? "").trim();
    const target = String(validation.to_target ?? "").trim();
    if (!from || !target) continue;
    requested.push({ from, target, expected: String(validation.expected ?? "Reply") });
  }
  return requested;
}

/**
 * The connectivity verdict re-derived from the recorded ping texts, so a
 * lab saved while 3-of-4 pings were still marked failed reads as passed
 * today. This only ever upgrades a stored failure whose recorded texts do
 * show replies: a stored pass stands as recorded (a requested ping that
 * never ran already surfaces as its own "Not run" row and deviation), and
 * when no ping text can be re-read the stored aggregate stands unchanged.
 */
export function derivedConnectivityOk(lab: Lab): boolean | undefined {
  const executed = parseExecutedPings(lab);
  if (executed.length === 0) return lab.checks.connectivity?.ok;
  if (lab.checks.connectivity?.ok === true) return true;
  const plan = lab.plan;
  const requested = requestedPingChecks(lab);
  if (requested.length > 0 && plan) {
    return requested.every((request) =>
      executed.some(
        (ping) =>
          ping.ok &&
          ping.from === request.from &&
          executedTargetMatches(ping.target, request.target, plan),
      ),
    );
  }
  const provenByTarget = new Map<string, boolean>();
  for (const ping of executed) {
    const key = `${ping.from}->${ping.target}`;
    provenByTarget.set(key, (provenByTarget.get(key) ?? false) || ping.ok);
  }
  return [...provenByTarget.values()].every(Boolean);
}

/**
 * Ping rows come from the plan's requested checks, plus the ping that was
 * actually recorded. A requested check with no recorded result is "Not run",
 * never "Passed".
 */
export function pingMatrix(lab: Lab): PingRow[] {
  const rows: PingRow[] = [];
  const executed = parseExecutedPings(lab);
  const used = new Set<number>();
  const requested = requestedPingChecks(lab);

  for (const check of requested) {
    let result: PingRow["result"] = "Not run";
    let detail = "No recorded ping result for this check.";
    let target = check.target;
    const sameSource = executed.findIndex(
      (ping, index) => !used.has(index) && ping.from === check.from,
    );
    const matchesTarget = (ping: ExecutedPing, index: number) =>
      !used.has(index) &&
      ping.from === check.from &&
      lab.plan !== null &&
      executedTargetMatches(ping.target, check.target, lab.plan);
    // Prefer a passing attempt: a failed first try (0 replies while STP was
    // still converging) retried to success proves the ping; fall back to the
    // failed attempt so the row reads "Failed" rather than "Not run".
    let matchIndex = executed.findIndex((ping, index) => ping.ok && matchesTarget(ping, index));
    if (matchIndex < 0) matchIndex = executed.findIndex(matchesTarget);
    if (matchIndex >= 0) {
      const ping = executed[matchIndex];
      used.add(matchIndex);
      result = ping.ok ? "Passed" : "Failed";
      detail = ping.detail;
      target = `${check.target} (${ping.target})`;
    } else if (sameSource >= 0) {
      detail = `Recorded ping went to ${executed[sameSource].target}, not ${check.target}.`;
    }
    rows.push({ from: check.from, target, expected: check.expected, result, detail });
  }

  for (const [index, ping] of executed.entries()) {
    if (used.has(index)) continue;
    rows.push({
      from: ping.from,
      target: ping.target,
      expected: "Reply",
      result: ping.ok ? "Passed" : "Failed",
      detail: ping.detail,
    });
  }

  return rows;
}

function inventoryEntries(lab: Lab, requested: RequestedDevice[]): CoverageEntry[] {
  const devices = planDevices(lab.plan);
  const entries: CoverageEntry[] = [];
  for (const item of requested) {
    const present = devices.filter((device) => device.kind === item.kind);
    const label = KIND_LABEL[item.kind];
    let state: CoverageState;
    if (present.length >= item.count) state = "met";
    else if (present.length > 0) state = "partial";
    else state = "not_met";
    const names = present.map((device) => device.name).join(", ");
    let evidence = `${present.length} of ${item.count} ${item.count === 1 ? label : plural(item.kind)} in the saved plan${names ? ` (${names})` : ""}.`;
    if (state !== "met") {
      const reason = capabilityReason(item.kind === "accesspoint" ? "wireless-clients" : item.kind === "printer" ? "printer" : "vlan-trunk");
      if (item.kind === "printer" && reason) evidence += ` ${reason}`;
    }
    entries.push({
      id: `inventory-${item.kind}`,
      text: `${item.count} ${label}${item.count === 1 ? "" : "s"}`,
      state,
      evidence,
    });
  }
  return entries;
}

function wirelessEntry(lab: Lab, requested: RequestedDevice[]): CoverageEntry | null {
  const laptops = requested.find((item) => item.kind === "laptop" && item.wireless);
  if (!laptops) return null;
  const wireless = wirelessLaptopCount(lab.plan);
  const accessPoints = planDevices(lab.plan).filter((device) => device.kind === "accesspoint");
  const state: CoverageState = wireless >= laptops.count ? "met" : wireless > 0 ? "partial" : "not_met";
  const reason = capabilityReason("wireless-clients");
  return {
    id: "wireless-laptops",
    text: `${laptops.count} laptops connected over Wi-Fi`,
    state,
    evidence:
      `${wireless} of ${laptops.count} laptops have wireless enabled in the plan. ` +
      `${accessPoints.length} access point${accessPoints.length === 1 ? "" : "s"} recorded.` +
      (reason ? ` ${reason}` : ""),
  };
}

function separationEntry(lab: Lab): CoverageEntry | null {
  const networks = endHostNetworks(lab.plan);
  const vlans = labStats(lab).vlans;
  const state: CoverageState = vlans > 0 || networks.size > 1 ? "met" : lab.plan ? "not_met" : "unknown";
  const networkList = [...networks].map((network) => {
    const first = planDevices(lab.plan).find((device) =>
      Object.values(device.planDevice.interfaces ?? {}).some((value) => parseCidr(value)?.network === network),
    );
    const parsed = first ? Object.values(first.planDevice.interfaces).map(parseCidr).find((item) => item?.network === network) : null;
    return parsed ? `${intToIpv4(network)}/${parsed.prefix}` : "unknown";
  });
  return {
    id: "departments",
    text: "Departments separated (Administration / IT)",
    state,
    evidence:
      vlans > 0 || networks.size > 1
        ? `${vlans} VLAN${vlans === 1 ? "" : "s"} and ${networks.size} end-host subnet${networks.size === 1 ? "" : "s"} recorded.`
        : lab.plan
          ? `All end hosts share one subnet${networkList[0] ? ` (${networkList[0]})` : ""}; the plan has no VLANs.`
          : "No saved plan to evaluate.",
  };
}

function numberedEntries(lab: Lab, prompt: string, wireless: CoverageEntry | null, separation: CoverageEntry | null): CoverageEntry[] {
  const entries: CoverageEntry[] = [];
  const devices = planDevices(lab.plan);
  const linked = new Set<string>();
  for (const link of lab.plan?.links ?? []) {
    linked.add(link.device_a);
    linked.add(link.device_b);
  }
  const duplicates = lab.plan ? duplicateAddresses(lab.plan) : [];
  const serverService = serverServiceEvidence(lab);

  parseNumberedRequirements(prompt).forEach((text, index) => {
    let state: CoverageState = "unknown";
    let evidence = "No recorded check maps to this requirement.";
    if (/ping|test the network/i.test(text)) {
      state = lab.checks.connectivity ? (derivedConnectivityOk(lab) ? "met" : "not_met") : "unknown";
      evidence = lab.checks.connectivity
        ? lab.checks.connectivity.text.split(/\r?\n/)[0]
        : "No ping was recorded.";
    } else if (/wireless|wi-?fi/i.test(text)) {
      if (wireless) {
        state = wireless.state;
        evidence = wireless.evidence;
      }
    } else if (/unique ip|ip address/i.test(text)) {
      if (lab.plan) {
        state = duplicates.length === 0 ? "met" : "not_met";
        evidence = duplicates.length === 0
          ? "No duplicate IPv4 addresses in the saved plan."
          : `Duplicate addresses: ${duplicates.join(", ")}.`;
      }
    } else if (/server|network services/i.test(text)) {
      if (serverService) {
        state = "met";
        evidence = serverService;
      } else {
        state = "unknown";
        evidence = "No server service (DHCP/DNS/HTTP) was configured or read back in this lab.";
      }
    } else if (/department/i.test(text)) {
      if (separation) {
        state = separation.state;
        evidence = separation.evidence;
      }
    } else if (/connect all|devices properly|connectivity/i.test(text)) {
      if (devices.length > 0) {
        const unlinked = devices.filter((device) => !linked.has(device.name)).map((device) => device.name);
        const missingInventory = entries.length;
        void missingInventory;
        if (unlinked.length === 0) {
          state = "met";
          evidence = `Every planned device appears in at least one saved link (${lab.plan?.links.length ?? 0} links).`;
        } else {
          state = "partial";
          evidence = `Devices without a saved link: ${unlinked.join(", ")}.`;
        }
      }
    }
    entries.push({ id: `requirement-${index + 1}`, text, state, evidence });
  });
  return entries;
}

function summaryFromChecks(lab: Lab): string[] {
  const lines: string[] = [];
  if (lab.checks.validation) {
    lines.push(`Plan validation: ${lab.checks.validation.ok ? "passed" : "failed"}.`);
  }
  const deploy = /Devices:\s*(\d+)\/(\d+)\s*verified[\s\S]*?Links:\s*(\d+)\/(\d+)\s*verified/i.exec(lab.checks.deploy?.text ?? "");
  if (deploy) {
    lines.push(`Deployment: ${deploy[1]}/${deploy[2]} devices and ${deploy[3]}/${deploy[4]} links verified.`);
  } else if (lab.checks.deploy) {
    lines.push(`Deployment: ${lab.checks.deploy.ok ? "confirmed" : "failed"}.`);
  }
  const ping = lab.checks.connectivity;
  if (ping) {
    const totals = [...ping.text.matchAll(/Sent\s*=\s*(\d+),\s*Received\s*=\s*(\d+)/gi)].reduce(
      (sum, match) => ({
        sent: sum.sent + Number(match[1]),
        received: sum.received + Number(match[2]),
      }),
      { sent: 0, received: 0 },
    );
    lines.push(
      derivedConnectivityOk(lab)
        ? `Ping: ${totals.sent > 0 ? `${totals.received} of ${totals.sent} replies` : "passed"}.`
        : "Ping: failed.",
    );
  }
  if (lab.configurations.length > 0) {
    const running = lab.configurations.filter((item) => item.source === "running").length;
    lines.push(`Configurations: ${running} running configuration${running === 1 ? "" : "s"} read back.`);
  }
  return lines;
}

function buildDeviations(lab: Lab, coverage: CoverageEntry[], pings: PingRow[]): Deviation[] {
  const deviations: Deviation[] = [];
  for (const entry of coverage) {
    if (entry.id.startsWith("inventory-") && entry.state !== "met") {
      const kind = entry.id.replace("inventory-", "") as DeviceKind;
      const label = KIND_LABEL[kind];
      deviations.push({
        title: `${label.charAt(0).toUpperCase()}${label.slice(1)} not as requested`,
        detail: entry.evidence,
      });
    }
  }
  const wireless = coverage.find((entry) => entry.id === "wireless-laptops");
  if (wireless && wireless.state !== "met") {
    deviations.push({ title: "Laptops are not wireless", detail: wireless.evidence });
  }
  const separation = coverage.find((entry) => entry.id === "departments");
  if (separation && separation.state === "not_met") {
    deviations.push({ title: "Departments share one network", detail: separation.evidence });
  }
  const services = coverage.find((entry) => /server|network services/i.test(entry.text));
  if (services && services.state === "unknown") {
    deviations.push({
      title: "Server services were not verified",
      detail: services.evidence,
    });
  }

  const leases = [...(lab.checks.deploy?.text ?? "").matchAll(/([A-Za-z0-9_-]+)\s+(\d+\.\d+\.\d+\.\d+)\s+\(table said\s+(\d+\.\d+\.\d+\.\d+)\)/g)];
  if (leases.length > 0) {
    deviations.push({
      title: "Live DHCP leases differ from the plan's addresses",
      detail:
        leases.slice(0, 8).map((match) => `${match[1]} uses ${match[2]}, the plan said ${match[3]}`).join("; ") +
        ". Use the live leases when testing.",
    });
  }

  for (const ping of pings.filter((row) => row.result === "Not run")) {
    deviations.push({
      title: `Requested ping not run: ${ping.from} → ${ping.target}`,
      detail: ping.detail,
    });
  }
  return deviations;
}

export function assessLab(lab: Lab): LabAssessment {
  const prompt = lab.prompt ?? "";
  const requested = parseRequestedDevices(prompt);
  const wireless = wirelessEntry(lab, requested);
  const separation = requestedDepartments(prompt) ? separationEntry(lab) : null;

  const coverage = [
    ...inventoryEntries(lab, requested),
    ...(wireless ? [wireless] : []),
    ...(separation ? [separation] : []),
    ...numberedEntries(lab, prompt, wireless, separation),
  ];

  const states = coverage.map((entry) => entry.state);
  const connectivityOk = derivedConnectivityOk(lab);
  const health = labStatus({
    status: lab.status,
    checks: {
      ...lab.checks,
      ...(lab.checks.connectivity && connectivityOk !== undefined
        ? { connectivity: { ...lab.checks.connectivity, ok: connectivityOk } }
        : {}),
    },
    requirements: states,
  });
  const counts = coverageSummary(states);
  const pings = pingMatrix(lab);
  const stats = labStats(lab);
  const healthLabel = LAB_HEALTH_LABEL[health];

  const summaryLines = summaryFromChecks(lab);
  const coverageLine = `${counts.met} of ${counts.total} requirements met${counts.notMet > 0 ? `, ${counts.notMet} not met` : ""}.`;
  const solution = [
    `${cleanTitle(prompt || lab.title)} — ${healthLabel}.`,
    coverageLine,
    ...summaryLines,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    title: cleanTitle(prompt || lab.title),
    health,
    healthLabel,
    coverage,
    summary: { ...counts, unknown: states.filter((state) => state === "unknown").length },
    deviations: buildDeviations(lab, coverage, pings),
    pings,
    stats,
    solution,
  };
}
