import data from "../../../capabilities.json";

export type CapabilityStatus =
  | "verified"
  | "unsupported"
  | "blocked_by_allowlist"
  | "unknown";

export type Capability = {
  id: string;
  label: string;
  group: string;
  status: CapabilityStatus;
  tools?: string[];
  evidence?: string;
  reason?: string;
  probe?: { tool: string; instruction: string };
};

export type CapabilityFile = {
  updatedAt: string;
  sources: string[];
  capabilities: Capability[];
};

const file = data as CapabilityFile;

export function capabilities(): Capability[] {
  return file.capabilities;
}

export function capacityByStatus(status: CapabilityStatus): Capability[] {
  return file.capabilities.filter((capability) => capability.status === status);
}

/** Only these may be described as supported anywhere in the UI or report. */
export function verified(): Capability[] {
  return capacityByStatus("verified");
}

export function blocked(): Capability[] {
  return capacityByStatus("blocked_by_allowlist");
}

export function unsupported(): Capability[] {
  return capacityByStatus("unsupported");
}

export function unknown(): Capability[] {
  return capacityByStatus("unknown");
}

export function capability(id: string): Capability | undefined {
  return file.capabilities.find((entry) => entry.id === id);
}

/** Stable reason text for a missing requirement, used by report coverage. */
export function capabilityReason(id: string): string | undefined {
  const entry = capability(id);
  if (!entry) return undefined;
  return entry.reason ?? entry.evidence;
}

export function capabilitiesUpdatedAt(): string {
  return file.updatedAt;
}

export function capabilitiesSources(): string[] {
  return file.sources;
}
