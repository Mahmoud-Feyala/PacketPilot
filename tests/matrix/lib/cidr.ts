/**
 * Minimal IPv4 math for the stress-test oracle. Implemented independently
 * of src/lib/plan/ip.ts on purpose: the judge must not trust the system
 * under test, not even its utility belt.
 */

export type Cidr = {
  ip: string;
  prefix: number;
  network: number;
  broadcast: number;
};

export function parseIpv4(text: string): number | null {
  const parts = String(text ?? "").trim().split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = ((value << 8) | octet) >>> 0;
  }
  return value;
}

export function intToIpv4(value: number): string {
  return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join(".");
}

export function parseCidr(text: string): Cidr | null {
  const trimmed = String(text ?? "").trim();
  const slash = trimmed.indexOf("/");
  const ipText = slash >= 0 ? trimmed.slice(0, slash) : trimmed;
  const prefix = slash >= 0 ? Number(trimmed.slice(slash + 1)) : 32;
  const ip = parseIpv4(ipText);
  if (ip === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) return null;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  return { ip: intToIpv4(ip), prefix, network, broadcast };
}

export function ipInCidr(ip: string, cidr: Cidr): boolean {
  const value = parseIpv4(ip);
  return value !== null && value >= cidr.network && value <= cidr.broadcast;
}

export function cidrsOverlap(a: Cidr, b: Cidr): boolean {
  return a.network <= b.broadcast && b.network <= a.broadcast;
}

/** Duplicate IPv4 addresses across a device->interfaces map (host part only). */
export function duplicateIps(
  devices: Array<{ name: string; interfaces?: Record<string, string> }>,
): Array<{ ip: string; devices: string[] }> {
  const seen = new Map<string, string[]>();
  for (const device of devices) {
    for (const value of Object.values(device.interfaces ?? {})) {
      const parsed = parseCidr(value);
      if (!parsed) continue;
      const list = seen.get(parsed.ip) ?? [];
      list.push(device.name);
      seen.set(parsed.ip, list);
    }
  }
  return [...seen.entries()]
    .filter(([, names]) => names.length > 1)
    .map(([ip, names]) => ({ ip, devices: names }));
}
