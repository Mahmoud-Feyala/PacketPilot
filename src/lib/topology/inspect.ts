/**
 * Read-only inspection of a saved plan for the topology tab.
 *
 * The inspector must never invent a peer, a port or a cable: everything comes
 * from `plan.links`, and a device with no saved link simply has no peers.
 */

import type { Plan, PlanLink } from "@/lib/plan/schema";

export type DevicePeer = {
  name: string;
  port: string;
  peerPort: string;
  cable: string;
  trunk: boolean;
};

function trunkPorts(plan: Plan): Set<string> {
  const ports = new Set<string>();
  for (const raw of plan.trunks as Array<Record<string, unknown>>) {
    for (const value of [raw.port, raw.interface]) {
      if (typeof value === "string" && value.trim()) ports.add(value.trim());
    }
  }
  return ports;
}

/** A link is a trunk when the plan says so, by cable name or trunk port. */
export function isTrunkLink(plan: Plan, link: PlanLink): boolean {
  if ((link.cable ?? "").toLowerCase() === "trunk") return true;
  const ports = trunkPorts(plan);
  return ports.has(link.port_a) || ports.has(link.port_b);
}

/** Distinct cable types actually used, in first-use order, with `trunk`. */
export function cableTypes(plan: Plan): string[] {
  const seen: string[] = [];
  for (const link of plan.links) {
    const value = isTrunkLink(plan, link)
      ? "trunk"
      : (link.cable || "straight").toLowerCase();
    if (!seen.includes(value)) seen.push(value);
  }
  return seen;
}

/** Device names directly linked to `name` (its neighbourhood on the canvas). */
export function adjacentDeviceIds(plan: Plan, name: string): Set<string> {
  const adjacent = new Set<string>();
  for (const link of plan.links) {
    if (link.device_a === name) adjacent.add(link.device_b);
    if (link.device_b === name) adjacent.add(link.device_a);
  }
  adjacent.delete(name);
  return adjacent;
}

/** Every link that touches `name`, from this device's point of view. */
export function devicePeers(plan: Plan, name: string): DevicePeer[] {
  const peers: DevicePeer[] = [];
  for (const link of plan.links) {
    const isA = link.device_a === name;
    const isB = link.device_b === name;
    if (!isA && !isB) continue;
    peers.push({
      name: isA ? link.device_b : link.device_a,
      port: isA ? link.port_a : link.port_b,
      peerPort: isA ? link.port_b : link.port_a,
      cable: (link.cable || "straight").toLowerCase(),
      trunk: isTrunkLink(plan, link),
    });
  }
  return peers;
}
