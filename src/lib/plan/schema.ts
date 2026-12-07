import { z } from "zod";

export const DeviceSchema = z
  .object({
    name: z.string().min(1),
    model: z.string().min(1),
    category: z.string().min(1).default("unknown"),
    role: z.string().default(""),
    x: z.number().finite().default(0),
    y: z.number().finite().default(0),
    interfaces: z.record(z.string(), z.string()).default({}),
    gateway: z.string().default(""),
    interfaces_v6: z.record(z.string(), z.string()).default({}),
    gateway_v6: z.string().default(""),
    vlan: z.number().int().nonnegative().default(0),
    wireless: z.boolean().default(false),
    ap: z.string().default(""),
  })
  .passthrough();

export const LinkSchema = z
  .object({
    device_a: z.string().min(1),
    port_a: z.string().min(1),
    device_b: z.string().min(1),
    port_b: z.string().min(1),
    cable: z.string().default("straight"),
  })
  .passthrough();

export const PlanSchema = z
  .object({
    name: z.string().default("topology"),
    devices: z.array(DeviceSchema).min(1),
    links: z.array(LinkSchema).default([]),
    modules: z.array(z.unknown()).default([]),
    vlans: z.array(z.unknown()).default([]),
    trunks: z.array(z.unknown()).default([]),
    access_ports: z.array(z.unknown()).default([]),
    subinterfaces: z.array(z.unknown()).default([]),
    validations: z.array(z.unknown()).default([]),
  })
  .passthrough();

export type Plan = z.infer<typeof PlanSchema>;
export type PlanDevice = z.infer<typeof DeviceSchema>;
export type PlanLink = z.infer<typeof LinkSchema>;

export type PlanParseResult =
  | { ok: true; plan: Plan }
  | { ok: false; reason: string };

const NOISE_DEVICES = /power distribution/i;

export function isNetworkDevice(device: PlanDevice): boolean {
  return !NOISE_DEVICES.test(device.model) && !NOISE_DEVICES.test(device.name);
}

/** Extract the first balanced JSON object that looks like a topology plan. */
export function extractPlanJson(text: string): unknown | null {
  if (!text) return null;
  for (let start = 0; start < text.length; start += 1) {
    if (text[start] !== "{") continue;
    const candidate = balancedObject(text, start);
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && Array.isArray(parsed.devices) && parsed.devices.length > 0) {
        return parsed;
      }
    } catch {
      // keep scanning
    }
    start += candidate.length - 1;
  }
  return null;
}

function balancedObject(text: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

export function parsePlan(text: string): PlanParseResult {
  const raw = extractPlanJson(text);
  if (!raw) return { ok: false, reason: "No topology JSON found in tool output." };
  const result = PlanSchema.safeParse(raw);
  if (!result.success) {
    const first = result.error.issues[0];
    return {
      ok: false,
      reason: first
        ? `${first.path.join(".") || "plan"}: ${first.message}`
        : "Plan did not match the expected schema.",
    };
  }
  return { ok: true, plan: result.data };
}

export function planCounts(plan: Plan) {
  const devices = plan.devices.filter(isNetworkDevice);
  return {
    devices: devices.length,
    routers: devices.filter((d) => d.category === "router").length,
    switches: devices.filter((d) => d.category === "switch").length,
    pcs: devices.filter((d) => d.category === "pc").length,
    servers: devices.filter((d) => d.category === "server").length,
    links: plan.links.length,
    vlans: new Set(devices.map((d) => d.vlan).filter((v) => v > 0)).size,
  };
}
