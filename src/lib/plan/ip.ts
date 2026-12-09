import type { Plan } from "./schema";
import { isNetworkDevice } from "./schema";

export type Cidr = { address: string; prefix: number; network: number; mask: number };

export function ipv4ToInt(address: string): number | null {
  const parts = address.trim().split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value >>> 0;
}

export function intToIpv4(value: number): string {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join(".");
}

export function parseCidr(value: string): Cidr | null {
  const match = /^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/.exec(value.trim());
  if (!match) return null;
  const address = match[1];
  const prefix = Number(match[2]);
  if (prefix < 0 || prefix > 32) return null;
  const numeric = ipv4ToInt(address);
  if (numeric === null) return null;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return { address, prefix, mask, network: (numeric & mask) >>> 0 };
}

export function sameSubnet(a: string, b: string): boolean {
  const left = parseCidr(a);
  const right = parseCidr(b);
  if (!left || !right) return false;
  return left.prefix === right.prefix && left.network === right.network;
}

export function isGatewayInSubnet(ip: string, gateway: string): boolean {
  const parsed = parseCidr(ip);
  const gw = ipv4ToInt(gateway);
  if (!parsed || gw === null) return false;
  return ((gw & parsed.mask) >>> 0) === parsed.network;
}

/**
 * Does an executed ping target prove the requested one? The executed target
 * may be the device name itself, an IPv4 address, or the plan address of the
 * requested device — anything else (another device's address) does not count.
 */
export function executedTargetMatches(
  executedTarget: string,
  requestedTarget: string,
  plan: Plan,
): boolean {
  if (executedTarget === requestedTarget) return true;
  for (const device of plan.devices.filter(isNetworkDevice)) {
    const addresses = Object.values(device.interfaces ?? {})
      .map(parseCidr)
      .filter((parsed) => parsed !== null)
      .map((parsed) => parsed.address);
    if (device.name === requestedTarget && addresses.includes(executedTarget)) {
      return true;
    }
    if (device.name === executedTarget && addresses.includes(requestedTarget)) {
      return true;
    }
  }
  return false;
}

export type IpRow = {
  device: string;
  model: string;
  interface: string;
  address: string;
  gateway: string;
  vlan: number;
};

export function ipTable(plan: Plan): IpRow[] {
  const rows: IpRow[] = [];
  for (const device of plan.devices.filter(isNetworkDevice)) {
    const entries = Object.entries(device.interfaces ?? {});
    if (entries.length === 0) {
      rows.push({
        device: device.name,
        model: device.model,
        interface: "—",
        address: "—",
        gateway: device.gateway || "—",
        vlan: device.vlan,
      });
      continue;
    }
    for (const [name, value] of entries) {
      rows.push({
        device: device.name,
        model: device.model,
        interface: name,
        address: value,
        gateway: device.gateway || "—",
        vlan: device.vlan,
      });
    }
  }
  return rows;
}

export function duplicateAddresses(plan: Plan): string[] {
  const counts = new Map<string, number>();
  for (const device of plan.devices.filter(isNetworkDevice)) {
    for (const value of Object.values(device.interfaces ?? {})) {
      const parsed = parseCidr(value);
      if (!parsed) continue;
      counts.set(parsed.address, (counts.get(parsed.address) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([address]) => address);
}
