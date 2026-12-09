import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

describe("security headers", () => {
  it("removes the X-Powered-By fingerprint", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("sets baseline security headers on every path", async () => {
    const rules = await nextConfig.headers?.();
    expect(rules?.[0].source).toBe("/:path*");
    const headers = new Map(
      (rules?.[0].headers ?? []).map((header) => [header.key, header.value]),
    );

    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Referrer-Policy")).toBe("same-origin");
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("Permissions-Policy")).toContain("camera=()");
    expect(headers.get("Content-Security-Policy")).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers.get("Content-Security-Policy")).toContain("default-src 'self'");
  });

  it("lets only the print document be framed by this origin", async () => {
    // "Save PDF" loads /api/labs/<id>/report/print in a hidden same-origin
    // iframe; the global frame-ancestors 'none' blocked that frame (and with
    // it the document's window.print()) entirely. The narrow exception must
    // stay last so it replaces the global values for this route only.
    const rules = await nextConfig.headers?.();
    const printRule = rules?.[rules.length - 1];
    expect(printRule?.source).toBe("/api/labs/:id/report/print");
    const headers = new Map(
      (printRule?.headers ?? []).map((header) => [header.key, header.value]),
    );

    expect(headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(headers.get("Content-Security-Policy")).toContain(
      "frame-ancestors 'self'",
    );
    expect(headers.get("Content-Security-Policy")).not.toContain(
      "frame-ancestors 'none'",
    );
    expect(headers.get("Content-Security-Policy")).toContain("object-src 'none'");
  });
});
