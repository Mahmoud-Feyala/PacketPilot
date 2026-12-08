import { randomBytes } from "node:crypto";

const sessions = new Set<string>();

/** Development-only fallback. Never used when NODE_ENV is production. */
const DEV_FALLBACK = { username: "admin", password: "netai123" };

export function createSession(): string {
  const token = randomBytes(24).toString("base64url");
  sessions.add(token);
  return token;
}

export function isSessionValid(token: string | undefined): boolean {
  return Boolean(token && sessions.has(token));
}

export function destroySession(token: string | undefined): void {
  if (token) sessions.delete(token);
}

/**
 * Credentials for the local single-user login.
 *
 * Production requires APP_PASSWORD. If it is missing, `configured` is false and
 * the login route refuses to authenticate instead of falling back to a
 * well-known default.
 */
export function authConfig(): {
  username: string;
  password: string;
  configured: boolean;
} {
  const production = process.env.NODE_ENV === "production";
  const username = process.env.APP_USERNAME?.trim() || DEV_FALLBACK.username;
  const password =
    process.env.APP_PASSWORD?.trim() ||
    (production ? "" : DEV_FALLBACK.password);
  return { username, password, configured: password.length > 0 };
}
