"use client";

/**
 * Recovery for a stale or expired session cookie.
 *
 * The page middleware only checks that the cookie exists, so an expired
 * (or pre-upgrade) cookie keeps the user on /app while every API call
 * answers 401 — and /login bounces straight back to /app whenever a cookie
 * is present. Clearing the cookie through the logout route (which needs no
 * valid session) and going to /login breaks that loop: the user simply
 * signs in again instead of staring at "Sign in required." on a screen
 * that says they are logged in.
 */
let redirecting = false;

export async function redirectToLoginIfUnauthorized(
  response: Response,
): Promise<boolean> {
  if (response.status !== 401) return false;
  if (redirecting) return true;
  redirecting = true;
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  window.location.assign("/login");
  return true;
}
