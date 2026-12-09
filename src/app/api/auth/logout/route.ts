import { NextResponse } from "next/server";
import {
  destroySession,
  SESSION_COOKIE,
  sessionTokenFromCookieHeader,
} from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  destroySession(sessionTokenFromCookieHeader(request.headers.get("cookie")));
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return response;
}
