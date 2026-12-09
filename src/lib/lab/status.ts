/**
 * Single definition of the lab health shown in the header chip and the report.
 *
 * A green "verified" is only allowed when every requirement is met and every
 * recorded check passed. Anything else is "partial" or "failed" — never
 * "deployed and verified" just because deployment returned success.
 */
export type CoverageState = "met" | "partial" | "not_met" | "unknown";
export type LabHealth = "verified" | "partial" | "failed";

export type LabStatusInput = {
  /** Lab status from storage; a failed or cancelled run can never be verified. */
  status?: string;
  /**
   * Recorded scalar checks, as stored in lab.json. (`pings` is a per-ping
   * list whose aggregate is `connectivity`, so it is not a gate of its own.)
   */
  checks?:
    | {
        bridge?: { ok: boolean };
        validation?: { ok: boolean };
        deploy?: { ok: boolean };
        connectivity?: { ok: boolean };
        health?: { ok: boolean };
      }
    | undefined;
  /** Coverage states for the parsed requirements, if any were extracted. */
  requirements?: CoverageState[] | undefined;
};

export const LAB_HEALTH_LABEL: Record<LabHealth, string> = {
  verified: "Verified",
  partial: "Partially met",
  failed: "Failed",
};

export const COVERAGE_LABEL: Record<CoverageState, string> = {
  met: "Met",
  partial: "Partial",
  not_met: "Not met",
  unknown: "Not verified",
};

export function labStatus({ status, checks = {}, requirements }: LabStatusInput): LabHealth {
  if (status === "failed" || status === "cancelled") return "failed";

  const results = [
    checks.bridge,
    checks.validation,
    checks.deploy,
    checks.connectivity,
    checks.health,
  ].filter((check): check is { ok: boolean } => check !== undefined);
  if (results.some((check) => !check?.ok)) return "failed";

  if (requirements && requirements.length > 0) {
    const unmet = requirements.filter((state) => state !== "met").length;
    if (unmet > 0) return "partial";
    return results.length > 0 ? "verified" : "partial";
  }

  // No parsed requirements: rely on checks only, and never claim more than the
  // recorded tool results proved.
  return results.length > 0 && results.every((check) => check.ok)
    ? "verified"
    : "partial";
}

/** Counts for the coverage line, e.g. "3 of 6 requirements met". */
export function coverageSummary(states: CoverageState[]): {
  total: number;
  met: number;
  partial: number;
  notMet: number;
} {
  return {
    total: states.length,
    met: states.filter((state) => state === "met").length,
    partial: states.filter((state) => state === "partial").length,
    notMet: states.filter((state) => state === "not_met").length,
  };
}
