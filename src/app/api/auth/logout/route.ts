import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const token = request.headers.get("cookie")
    ?.split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("netai_session="))
    ?.split("=")[1];
  destroySession(token);
  const response = NextResponse.json({ ok: true });
  response.cookies.set("netai_session", "", { httpOnly: true, path: "/", maxAge: 0 });
  return response;
}
