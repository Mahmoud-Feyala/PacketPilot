import type { Check } from "../lab/schema";
import { parsePlan, type Plan } from "../plan/schema";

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

export function lastAssistantText(
  messages: Array<{ id: string; type: string; parts: Array<Record<string, unknown>> }>,
): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message.type !== "assistant") continue;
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
  const candidates = [...tools]
    .reverse()
    .filter((tool) =>
      /pt_plan_topology|pt_full_build/.test(tool.name),
    );
  for (const tool of candidates) {
    if (tool.status !== "completed") continue;
    const parsed = parsePlan(tool.text);
    if (parsed.ok) return parsed.plan;
  }
  return null;
}

export function buildChecks(tools: ToolRecord[]): {
  checks: {
    bridge?: Check;
    validation?: Check;
    deploy?: Check;
    connectivity?: Check;
    health?: Check;
  };
  screenshots: Array<{ path: string; bytes?: number }>;
} {
  const now = Date.now();
  const checks: ReturnType<typeof buildChecks>["checks"] = {};
  const screenshots: Array<{ path: string; bytes?: number }> = [];

  const bridge = findTool(tools, "pt_bridge_status");
  if (bridge) {
    checks.bridge = {
      ok: bridge.status === "completed" && /CONNECTED/i.test(bridge.text),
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
    checks.deploy = {
      ok:
        deploy.status === "completed" &&
        /deployed|verified/i.test(deploy.text) &&
        !/failed|error/i.test(deploy.text),
      text: deploy.text,
      at: now,
    };
  }

  const connectivity = findTool(tools, "pt_verify_connectivity");
  if (connectivity) {
    checks.connectivity = {
      ok:
        connectivity.status === "completed" &&
        /CONNECTIVITY OK|0% loss|Received = \d+/i.test(connectivity.text) &&
        !/FAILED|unreachable|timed out/i.test(connectivity.text),
      text: connectivity.text,
      at: now,
    };
  }

  const health = findTool(tools, "pt_health_check");
  if (health) {
    let ok = false;
    try {
      const parsed = JSON.parse(health.text) as { healthy?: unknown };
      ok = parsed.healthy === true;
    } catch {
      ok = /"healthy"\s*:\s*true/i.test(health.text);
    }
    checks.health = { ok, text: health.text, at: now };
  }

  for (const tool of tools) {
    if (!tool.name.endsWith("pt_screenshot") || tool.status !== "completed") continue;
    try {
      const parsed = JSON.parse(tool.text) as { path?: string; bytes?: number };
      if (parsed.path) screenshots.push({ path: parsed.path, bytes: parsed.bytes });
    } catch {
      // screenshot output not machine-readable
    }
  }

  return { checks, screenshots };
}

export function firstFailedTool(tools: ToolRecord[]): ToolRecord | undefined {
  return tools.find((tool) => tool.status === "error");
}
