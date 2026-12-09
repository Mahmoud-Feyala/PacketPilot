import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { isSessionValid, sessionTokenFromCookieHeader } from "./auth";
import { en } from "./i18n/en";

export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(data, init);
}

export function fail(status: number, message: string): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Gate for API routes that expose lab data or drive Packet Tracer. The page
 * middleware only checks that a cookie exists; this verifies the signed
 * session token, so a forged or expired cookie grants nothing.
 * Returns a 401 response when unauthenticated, otherwise null.
 */
export function requireSession(request: Request): NextResponse | null {
  const token = sessionTokenFromCookieHeader(request.headers.get("cookie"));
  if (!isSessionValid(token)) return fail(401, en.errors.unauthorized);
  return null;
}

export async function parseJson<T>(
  request: Request,
  schema: ZodType<T>,
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { ok: false, response: fail(400, "Body must be JSON.") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: fail(400, parsed.error.issues[0]?.message ?? "Invalid input."),
    };
  }
  return { ok: true, data: parsed.data };
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected error.";
}
