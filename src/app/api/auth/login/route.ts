import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authConfig,
  clearLoginFailures,
  createSession,
  credentialsMatch,
  isLoginThrottled,
  LOGIN_MAX_FAILURES,
  loginAttemptKey,
  recordLoginFailure,
  SESSION_COOKIE,
  SESSION_TTL_MS,
} from "@/lib/auth";

export const runtime = "nodejs";

const LoginSchema = z.object({
  username: z.string().trim(),
  password: z.string(),
});

export async function POST(request: Request) {
  const parsed = LoginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter both username and password." }, { status: 400 });
  }

  const credentials = authConfig();
  if (!credentials.configured) {
    return NextResponse.json(
      { error: "APP_PASSWORD is not set. Add it to your environment, then restart the server." },
      { status: 503 },
    );
  }

  const attemptKey = loginAttemptKey(parsed.data.username, request);
  if (isLoginThrottled(attemptKey)) {
    return NextResponse.json(
      { error: `Too many failed attempts. Try again in a few minutes (limit ${LOGIN_MAX_FAILURES} per 15 minutes).` },
      { status: 429 },
    );
  }

  if (!credentialsMatch(parsed.data.username, parsed.data.password)) {
    recordLoginFailure(attemptKey);
    return NextResponse.json({ error: "The username or password is incorrect." }, { status: 401 });
  }
  clearLoginFailures(attemptKey);

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, createSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
  return response;
}
