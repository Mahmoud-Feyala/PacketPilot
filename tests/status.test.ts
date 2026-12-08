import { describe, expect, it } from "vitest";
import { coverageSummary, labStatus } from "../src/lib/lab/status";

describe("labStatus", () => {
  it("verifies only when every requirement and every check passed", () => {
    expect(
      labStatus({
        status: "deployed",
        checks: { deploy: { ok: true }, connectivity: { ok: true } },
        requirements: ["met", "met", "met"],
      }),
    ).toBe("verified");
  });

  it("reports the real lab as partially met, never verified", () => {
    // lab_a549afc0: deploy/connectivity/health passed, but printer, Wi-Fi and
    // department separation did not.
    expect(
      labStatus({
        status: "deployed",
        checks: {
          bridge: { ok: true },
          validation: { ok: true },
          deploy: { ok: true },
          connectivity: { ok: true },
          health: { ok: true },
        },
        requirements: ["met", "not_met", "not_met", "partial", "met"],
      }),
    ).toBe("partial");
  });

  it("fails when any recorded check failed", () => {
    expect(
      labStatus({
        status: "deployed",
        checks: { deploy: { ok: true }, health: { ok: false } },
        requirements: ["met"],
      }),
    ).toBe("failed");
  });

  it("fails a failed or cancelled run regardless of checks", () => {
    expect(labStatus({ status: "failed", checks: { deploy: { ok: true } } })).toBe("failed");
    expect(labStatus({ status: "cancelled", checks: {} })).toBe("failed");
  });

  it("does not claim verified when requirements are met but nothing ran", () => {
    expect(labStatus({ status: "planned", checks: {}, requirements: ["met"] })).toBe("partial");
  });

  it("without requirements, only passed checks can verify", () => {
    expect(labStatus({ status: "deployed", checks: { deploy: { ok: true } } })).toBe("verified");
    expect(labStatus({ status: "draft", checks: {} })).toBe("partial");
  });
});

describe("coverageSummary", () => {
  it("counts met, partial and unmet", () => {
    expect(coverageSummary(["met", "met", "partial", "not_met", "unknown"])).toEqual({
      total: 5,
      met: 2,
      partial: 1,
      notMet: 1,
    });
  });
});
