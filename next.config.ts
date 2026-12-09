import type { NextConfig } from "next";

/**
 * Content-Security-Policy for this local-only app. `unsafe-inline`/`unsafe-eval`
 * stay because Next dev HMR and the inline theme script need them; everything
 * else is locked to this origin. Tighten further only with a browser test.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' ws: wss: https:",
  "frame-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

/**
 * The standalone print document (`/api/labs/<id>/report/print`) is loaded by
 * the app itself in a hidden iframe so the browser print dialog shows only the
 * report (see src/lib/workspace/print.ts). The global `frame-ancestors 'none'`
 * (+ `X-Frame-Options: DENY`) blocks even that same-origin frame: the iframe
 * lands on a chrome-error page and its `window.print()` never runs, so every
 * "Save PDF" button silently did nothing. This one route therefore allows
 * framing by this origin only — everything else stays unframeable.
 */
const PRINT_DOCUMENT_CSP = CONTENT_SECURITY_POLICY.replace(
  "frame-ancestors 'none'",
  "frame-ancestors 'self'",
);

function securityHeaders(csp: string, frameOptions: string) {
  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "same-origin" },
    { key: "X-Frame-Options", value: frameOptions },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=()",
    },
  ];
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ["@opencode/client"],
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders(CONTENT_SECURITY_POLICY, "DENY"),
      },
      // Listed last so these values replace the global ones for this route
      // when Next applies the matching header sets in order.
      {
        source: "/api/labs/:id/report/print",
        headers: securityHeaders(PRINT_DOCUMENT_CSP, "SAMEORIGIN"),
      },
    ];
  },
};

export default nextConfig;
