import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = request.cookies.get("netai_session")?.value;

  if (pathname === "/login" && session) {
    return NextResponse.redirect(new URL("/app", request.url));
  }

  if (pathname === "/app" || pathname.startsWith("/app/")) {
    if (!session) return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/login"],
};
