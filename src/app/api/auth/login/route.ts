import { NextResponse } from "next/server";
import { z } from "zod";
import { authConfig, createSession } from "@/lib/auth";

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
  if (parsed.data.username !== credentials.username || parsed.data.password !== credentials.password) {
    return NextResponse.json({ error: "The username or password is incorrect." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set("netai_session", createSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return response;
}
