import type { Check, DeviceConfiguration } from "../lab/schema";
import { parsePlan, PlanSchema, type Plan } from "../plan/schema";
import { executedTargetMatches } from "../plan/ip";
import { pingPassed } from "../lab/ping";
import { en } from "../i18n/en";

export type ToolRecord = {
  callId: string;
  name: string;
  status: string;
  input: unknown;
  text: string;
};

type MessagePart = Record<string, unknown> & {
  type?: string;
  name?: string;
  id?: string;
  state?: {
    status?: string;
    input?: unknown;
    content?: Array<{ type?: string; text?: string }>;
    error?: { message?: string } | string;
  };
};

function partText(part: MessagePart): string {
  const content = part.state?.content ?? [];
  const text = content
    .filter((item) => item?.type === "text" && typeof item.text === "string")
    .map((item) => item.text)
    .join("\n")
    .trim();
  if (text) return text;
  const error = part.state?.error;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && error.message) return error.message;
  return "";
}

export function collectTools(
  messages: Array<{ id: string; type: string; parts: Array<Record<string, unknown>> }>,
): ToolRecord[] {
  const tools: ToolRecord[] = [];
  for (const message of messages) {
    for (const raw of message.parts ?? []) {
      const part = raw as MessagePart;
      if (part.type !== "tool") continue;
      tools.push({
        callId: part.id ?? "",
        name: part.name ?? "tool",
        status: part.state?.status ?? "unknown",
        input: part.state?.input,
        text: partText(part),
      });
    }
  }
  return tools;
}

export function findTool(
  tools: ToolRecord[],
  suffix: string,
): ToolRecord | undefined {
  for (let i = tools.length - 1; i >= 0; i -= 1) {
    if (tools[i].name.endsWith(suffix)) return tools[i];
  }
  return undefined;
}

export function isPlanValidated(checks: {
  validation?: Pick<Check, "ok">;
}): boolean {
  return checks.validation?.ok === true;
}

export function isDeploymentVerified(checks: {
  bridge?: Pick<Check, "ok">;
  validation?: Pick<Check, "ok">;
  deploy?: Pick<Check, "ok">;
  connectivity?: Pick<Check, "ok">;
  health?: Pick<Check, "ok">;
}): boolean {
  return (
    checks.bridge?.ok === true &&
    isPlanValidated(checks) &&
    checks.deploy?.ok === true &&
    checks.connectivity?.ok === true &&
    checks.health?.ok === true
  );
}

export function isBridgeConnected(text: string): boolean {
  return (
    /\bCONNECTED\b/i.test(text) &&
    !/\bNOT\s+CONNECTED\b|\bDISCONNECTED\b/i.test(text)
  );
}

export function isDuplicateNameFailure(text: string): boolean {
  return /already has|duplicate/i.test(text);
}

export function lastAssistantText(
  messages: Array<{
    id: string;
    type: string;
    parts: Array<Record<string, unknown>>;
    error?: string;
  }>,
): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message.type !== "assistant") continue;
    if (message.error) {
      return `${en.errors.openCodeExecutionPrefix}: ${message.error}`;
    }
    const texts = (message.parts ?? [])
      .map((raw) => raw as MessagePart)
      .filter((part) => part.type === "text" && typeof part.text === "string")
      .map((part) => String(part.text));
    const joined = texts.join("\n").trim();
    if (joined) return joined;
  }
  return "";
}

export function extractPlan(tools: ToolRecord[]): Plan | null {
  // Prefer the plan the agent actually validated/deployed: the planner output
  // may still contain the default subnet when the request named another one.
  for (const tool of [...tools].reverse()) {
    if (!/pt_live_deploy|pt_validate_plan|pt_full_build/.test(tool.name)) continue;
    if (tool.status !== "completed") continue;
    const input = tool.input as { plan_json?: unknown } | undefined;
    const candidate = input?.plan_json;
    if (!candidate) continue;
    if (typeof candidate === "string") {
      const parsed = parsePlan(candidate);
      if (parsed.ok) return parsed.plan;
    } else {
      const parsed = PlanSchema.safeParse(candidate);
      if (parsed.success) return parsed.data;
    }
  }

  const candidates = [...tools]
    .reverse()
    .filter((tool) => /pt_plan_topology|pt_full_build/.test(tool.name));
  for (const tool of candidates) {
    if (tool.status !== "completed") continue;
    const parsed = parsePlan(tool.text);
    if (parsed.ok) return parsed.plan;
  }
  return null;
}

function objectRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function configurationEntries(
  text: string,
  deviceNames: string[],
): Array<{ device: string; text: string }> {
  try {
    const parsed: unknown = JSON.parse(text);
    const root = objectRecord(parsed);
    const candidate = root?.configurations ?? root?.configs ?? parsed;
    if (Array.isArray(candidate)) {
      const entries = candidate.flatMap((item) => {
        const record = objectRecord(item);
        const device = record?.device ?? record?.name;
        const config = record?.configuration ?? record?.config ?? record?.text;
        return typeof device === "string" &&
          typeof config === "string" &&
          (!deviceNames.length || deviceNames.includes(device))
          ? [{ device, text: config }]
          : [];
      });
      if (entries.length) return entries;
    } else {
      const record = objectRecord(candidate);
      const entries = Object.entries(record ?? {}).flatMap(([device, config]) =>
        typeof config === "string" &&
        (!deviceNames.length || deviceNames.includes(device))
          ? [{ device, text: config }]
          : [],
      );
      if (entries.length) return entries;
    }
  } catch {
    // The configuration generator may return plain CLI text instead of JSON.
  }

  const headers = deviceNames
    .map((device) => {
      const escaped = device.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const expression = new RegExp(
        `^\\s*(?:(?:={2,}|-{2,})\\s*)?(?:Device\\s*:\\s*)?${escaped}(?:\\s*\\([^\\r\\n)]*\\))?(?:\\s+configuration)?\\s*[-=:]*\\s*$`,
        "gm",
      );
      const matches = [...text.matchAll(expression)];
      const headings = matches.map((match) => ({
        device,
        start: match.index ?? 0,
        end: (match.index ?? 0) + match[0].length,
      }));
      if (headings.length) return headings;

      const hostname = new RegExp(`^\\s*hostname\\s+${escaped}\\s*$`, "gm");
      return [...text.matchAll(hostname)].map((match) => ({
        device,
        start: match.index ?? 0,
        end: (match.index ?? 0) + match[0].length,
      }));
    })
    .flat()
    .sort((a, b) => a.start - b.start);

  if (headers.length) {
    return headers.map((header, index) => ({
      device: header.device,
      text: text.slice(
        header.end,
        headers[index + 1]?.start ?? text.length,
      ).trim(),
    })).filter((entry) => entry.text);
  }

  return text.trim()
    ? [{ device: "Generated router and switch configurations", text: text.trim() }]
    : [];
}

function isRunningConfiguration(text: string): boolean {
  return (
    /(?:^|\n)\s*(?:Current configuration\b|version\s+\d|hostname\s+\S+|interface\s+\S+|boot-start-marker)/im.test(text) &&
    !/%\s*(?:invalid input|incomplete command|ambiguous command)|command not found/i.test(text)
  );
}

function runningConfigurationText(text: string): string {
  try {
    const parsed: unknown = JSON.parse(text);
    const candidates: string[] = [];
    const visit = (value: unknown, depth: number) => {
      if (depth > 4 || value === null || typeof value !== "object") return;
      if (Array.isArray(value)) {
        for (const item of value) visit(item, depth + 1);
        return;
      }
      for (const [key, nested] of Object.entries(value)) {
        if (
          ["output", "text", "result", "configuration", "config"].includes(key.toLowerCase()) &&
          typeof nested === "string"
        ) {
          candidates.push(nested);
        } else {
          visit(nested, depth + 1);
        }
      }
    };
    visit(parsed, 0);
    const config = candidates.find(isRunningConfiguration);
    if (config) return config.trim();
  } catch {
    // CLI output is commonly plain text.
  }
  return text.trim();
}

function artifactResult(text: string): { path?: string; bytes?: number } | null {
  try {
    const parsed: unknown = JSON.parse(text);
    const visit = (value: unknown, depth: number): { path?: string; bytes?: number } | null => {
      if (depth > 4 || value === null || typeof value !== "object") return null;
      if (Array.isArray(value)) {
        for (const item of value) {
          const result = visit(item, depth + 1);
          if (result?.path) return result;
        }
        return null;
      }
      const record = value as Record<string, unknown>;
      if (typeof record.path === "string") {
        return {
          path: record.path,
          bytes: typeof record.bytes === "number" ? record.bytes : undefined,
        };
      }
      for (const nested of Object.values(record)) {
        const result = visit(nested, depth + 1);
        if (result?.path) return result;
      }
      return null;
    };
    return visit(parsed, 0);
  } catch {
    return null;
  }
}

export function extractSavedProjectPath(tools: ToolRecord[]): string | null {
  const tool = findTool(tools, "pt_save_project");
  if (!tool || tool.status !== "completed") return null;
  const result = artifactResult(tool.text);
  if (result?.path && /\.pkt$/i.test(result.path)) return result.path;
  return tool.text.match(/[A-Za-z]:[\\/][^\r\n"<>|]+?\.pkt/i)?.[0] ?? null;
}

export function extractConfigurations(
  tools: ToolRecord[],
  plan: Plan | null,
): DeviceConfiguration[] {
  const now = Date.now();
  const devices = plan?.devices
    .filter((device) => device.category === "router" || device.category === "switch")
    .map((device) => device.name) ?? [];
  const configurations: DeviceConfiguration[] = [];

  for (const tool of tools) {
    if (tool.status !== "completed") continue;
    if (tool.name.endsWith("pt_cli")) {
      const input = objectRecord(tool.input);
      const device = input?.device;
      const text = runningConfigurationText(tool.text);
      const commands = input?.commands;
      const readsRunningConfig =
        Array.isArray(commands) &&
        commands.some((command) =>
          typeof command === "string" &&
          /^show\s+running-config$/i.test(command.trim()),
        );
      if (
        readsRunningConfig &&
        typeof device === "string" &&
        devices.includes(device) &&
        isRunningConfiguration(text)
      ) {
        configurations.push({
          device,
          source: "running",
          status: tool.status,
          text,
          at: now,
        });
      }
    } else if (tool.name.endsWith("pt_generate_configs")) {
      for (const entry of configurationEntries(tool.text, devices)) {
        configurations.push({
          ...entry,
          source: "generated",
          status: tool.status,
          at: now,
        });
      }
    }
  }
  const latest = new Map<string, DeviceConfiguration>();
  for (const configuration of configurations) {
    latest.set(`${configuration.source}:${configuration.device}`, configuration);
  }
  return [...latest.values()];
}

export type RequestedPing = { from: string; target: string; expected: string };

/** Ping validations the plan asked for, in plan order. */
export function requestedPings(plan: Plan | null | undefined): RequestedPing[] {
  if (!plan || !Array.isArray(plan.validations)) return [];
  const requested: RequestedPing[] = [];
  for (const raw of plan.validations) {
    const validation = raw as Record<string, unknown>;
    if (validation?.check_type !== "ping") continue;
    const from = String(validation.from_device ?? "").trim();
    const target = String(validation.to_target ?? "").trim();
    if (!from || !target) continue;
    requested.push({ from, target, expected: String(validation.expected ?? "Reply") });
  }
  return requested;
}

/** "PC1 → 192.168.0.4: CONNECTIVITY OK" -> { from: "PC1", target: "192.168.0.4" }. */
export function parsePingHeader(text: string): { from: string; target: string } | null {
  const line = (text ?? "")
    .split(/\r?\n/)
    .map((part) => part.trim())
    .find((part) => /→|->/.test(part));
  if (!line) return null;
  const match = /([A-Za-z0-9_.-]+)\s*(?:→|->)\s*([A-Za-z0-9_.:/-]+)/.exec(line);
  if (!match) return null;
  return { from: match[1], target: match[2].replace(/[:;,.]+$/, "") };
}

function pingToolOk(tool: ToolRecord): boolean {
  // Any reply proves the path (see lab/ping): a 3-of-4 ping that lost its
  // first packet to ARP during a fresh deploy is a pass, not a failure.
  return tool.status === "completed" && pingPassed(tool.text) === true;
}

export function buildChecks(
  tools: ToolRecord[],
  plan?: Plan | null,
): {
  checks: {
    bridge?: Check;
    validation?: Check;
    deploy?: Check;
    connectivity?: Check;
    pings?: Check[];
    health?: Check;
  };
  screenshots: Array<{
    path: string;
    bytes?: number;
    purpose: "topology" | "connectivity" | "configuration";
    device?: string;
  }>;
} {
  const now = Date.now();
  const checks: ReturnType<typeof buildChecks>["checks"] = {};
  const screenshots: Array<{
    path: string;
    bytes?: number;
    purpose: "topology" | "connectivity" | "configuration";
    device?: string;
  }> = [];

  const bridge = findTool(tools, "pt_bridge_status");
  if (bridge) {
    checks.bridge = {
      ok: bridge.status === "completed" && isBridgeConnected(bridge.text),
      text: bridge.text,
      at: now,
    };
  }

  const validation = findTool(tools, "pt_validate_plan");
  if (validation) {
    let ok = false;
    try {
      const parsed = JSON.parse(validation.text) as { valid?: unknown };
      ok = parsed.valid === true;
    } catch {
      ok = /"valid"\s*:\s*true/i.test(validation.text) || /valid plan/i.test(validation.text);
    }
    checks.validation = {
      ok: ok && validation.status === "completed",
      text: validation.text,
      at: now,
    };
  }

  const deploy = findTool(tools, "pt_live_deploy");
  if (deploy) {
    const text = deploy.text;
    const proven =
      /Topology deployed to Packet Tracer/i.test(text) ||
      /Devices:\s*(\d+)\s*\/\s*\1\s+verified/i.test(text) ||
      /deployed successfully/i.test(text);
    const blocked =
      /not deployed|already has|would create|duplicate|failed|\berror\b/i.test(text);
    checks.deploy = {
      ok: deploy.status === "completed" && proven && !blocked,
      text,
      at: now,
    };
  }

  // Every executed ping is kept, not just the last one: a plan can ask for
  // several (e.g. PC1 -> SRV1 and PC1 -> PC3). Connectivity only passes when
  // every executed ping passed AND, when the plan is known, every requested
  // ping has a matching executed result — an unrun requested ping can never
  // be reported as verified.
  const pingTools = tools.filter((tool) => tool.name.endsWith("pt_verify_connectivity"));
  if (pingTools.length > 0) {
    const pings: Check[] = pingTools.map((tool) => ({
      ok: pingToolOk(tool),
      text: tool.text,
      at: now,
    }));
    checks.pings = pings;
    const headers = pings.map((ping) => parsePingHeader(ping.text));
    const requested = plan ? requestedPings(plan) : [];
    let ok: boolean;
    if (requested.length > 0 && plan) {
      // Every requested ping needs a passing executed attempt to its own
      // target. A failed first try (STP still converging) followed by a
      // passing retry of the same ping counts as proven; pings to other
      // devices never substitute for a requested one.
      ok = requested.every((request) =>
        pings.some((ping, index) => {
          const header = headers[index];
          return (
            ping.ok &&
            header !== null &&
            header.from === request.from &&
            executedTargetMatches(header.target, request.target, plan)
          );
        }),
      );
    } else {
      // No requested pings in the plan: every distinct executed ping must
      // have at least one passing attempt (a failed first try retried to
      // success after fast-forward still proves that ping).
      const provenByTarget = new Map<string, boolean>();
      pings.forEach((ping, index) => {
        const header = headers[index];
        const key = header ? `${header.from}->${header.target}` : `ping-${index}`;
        provenByTarget.set(key, (provenByTarget.get(key) ?? false) || ping.ok);
      });
      ok = [...provenByTarget.values()].every(Boolean);
    }
    checks.connectivity = {
      ok,
      text: pingTools.map((tool) => tool.text.trim()).filter(Boolean).join("\n"),
      at: now,
    };
  }

  const health = findTool(tools, "pt_health_check");
  if (health) {
    let ok = false;
    try {
      const parsed = JSON.parse(health.text) as { healthy?: unknown };
      ok = health.status === "completed" && parsed.healthy === true;
    } catch {
      ok =
        health.status === "completed" &&
        /"healthy"\s*:\s*true/i.test(health.text);
    }
    checks.health = { ok, text: health.text, at: now };
  }

  for (const tool of tools) {
    const isTopology = tool.name.endsWith("pt_screenshot");
    const hostInput = objectRecord(tool.input);
    const configInputCommands = hostInput?.commands;
    const isConfigurationCapture =
      tool.name.endsWith("pt_cli") &&
      hostInput?.capture === true &&
      typeof hostInput.device === "string" &&
      Array.isArray(configInputCommands) &&
      configInputCommands.some(
        (command) =>
          typeof command === "string" &&
          /^show\s+running-config$/i.test(command.trim()),
      );
    const isConnectivityCapture =
      tool.name.endsWith("pt_host_command") &&
      typeof hostInput?.command === "string" &&
      /^ping\s+/i.test(hostInput.command.trim());
    if (
      (!isTopology && !isConnectivityCapture && !isConfigurationCapture) ||
      tool.status !== "completed"
    ) continue;
    if (
      isConnectivityCapture &&
      (!checks.connectivity?.ok ||
        !/CONNECTIVITY OK|Reply from\s+|Received\s*=\s*[1-9]\d*|0%\s*loss|ping\s+(?:was\s+)?(?:successful|succeeded)/i.test(tool.text))
    ) {
      continue;
    }
    try {
      const parsed = artifactResult(tool.text);
      if (parsed?.path) {
        screenshots.push({
          path: parsed.path,
          bytes: parsed.bytes,
          purpose: isTopology
            ? "topology"
            : isConfigurationCapture
              ? "configuration"
              : "connectivity",
          device: isConfigurationCapture ? String(hostInput.device) : undefined,
        });
      }
    } catch {
      // screenshot output not machine-readable
    }
  }

  return { checks, screenshots };
}

export function firstFailedTool(tools: ToolRecord[]): ToolRecord | undefined {
  return tools.find((tool) => tool.status === "error");
}
