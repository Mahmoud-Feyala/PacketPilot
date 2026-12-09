import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Development-only fallback. Never used when NODE_ENV is production. */
const DEV_FALLBACK = { username: "admin", password: "netai123" };

export const SESSION_COOKIE = "netai_session";
/** Session lifetime. Matches the cookie maxAge in the login route. */
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_REVOKED_SESSIONS = 1000;

/** Failed-login throttling: at most this many failures per window per key. */
export const LOGIN_MAX_FAILURES = 10;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

/**
 * Sessions are signed, stateless tokens (`<expires>.<nonce>.<hmac>`), not
 * entries in a server-side store. An in-memory store lost every session on
 * restart (and could differ per Next route bundle), while the browser kept
 * the cookie for 12h: the page middleware only checks that a cookie exists,
 * so the user stayed "logged in" yet every API call answered 401 — and
 * /login bounced straight back to /app, leaving no way to sign in again.
 * A signed token validates in any process and survives restarts.
 *
 * The secret is SESSION_SECRET when set, otherwise the app password (so
 * changing APP_PASSWORD also revokes outstanding sessions). Logout keeps a
 * process-wide denylist of revoked tokens, best-effort revocation.
 */
const REVOKED_KEY = Symbol.for("packetpilot.revokedSessions");
const LOGIN_FAILURES_KEY = Symbol.for("packetpilot.loginFailures");
type GlobalStore = Record<symbol, Map<string, unknown> | Set<string> | undefined>;
const globalStore = globalThis as unknown as GlobalStore;
const revokedSessions = (globalStore[REVOKED_KEY] ??
  new Set<string>()) as Set<string>;
globalStore[REVOKED_KEY] = revokedSessions;
const loginFailures = (globalStore[LOGIN_FAILURES_KEY] ??
  new Map<string, number[]>()) as Map<string, number[]>;
globalStore[LOGIN_FAILURES_KEY] = loginFailures;

function sessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  const credentials = authConfig();
  return credentials.configured ? credentials.password : "";
}

function signSession(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(payload, "utf8").digest();
}

export function createSession(now: number = Date.now()): string {
  const payload = `${now + SESSION_TTL_MS}.${randomBytes(16).toString("base64url")}`;
  return `${payload}.${signSession(payload, sessionSecret()).toString("base64url")}`;
}

export function isSessionValid(
  token: string | undefined,
  now: number = Date.now(),
): boolean {
  if (!token || revokedSessions.has(token)) return false;
  const secret = sessionSecret();
  if (!secret) return false;
  const [expiresRaw, nonce, signature, ...extra] = token.split(".");
  if (extra.length > 0 || !expiresRaw || !nonce || !signature) return false;
  const expiresAt = Number(expiresRaw);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return false;
  const expected = signSession(`${expiresRaw}.${nonce}`, secret);
  let provided: Buffer;
  try {
    provided = Buffer.from(signature, "base64url");
  } catch {
    return false;
  }
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export function destroySession(token: string | undefined): void {
  if (!token) return;
  revokedSessions.add(token);
  while (revokedSessions.size > MAX_REVOKED_SESSIONS) {
    const oldest = revokedSessions.values().next().value;
    if (oldest === undefined) break;
    revokedSessions.delete(oldest);
  }
}

/** Extract the session cookie value from a raw Cookie header, if present. */
export function sessionTokenFromCookieHeader(
  header: string | null | undefined,
): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) {
      const value = rest.join("=");
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return undefined;
}

/**
 * Constant-time text comparison. Both sides are hashed first, so the
 * comparison never short-circuits on length or on the first differing byte.
 */
export function timingSafeEqualText(a: string, b: string): boolean {
  const digestA = createHash("sha256").update(a, "utf8").digest();
  const digestB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(digestA, digestB);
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

/**
 * Check credentials without leaking which side failed: both comparisons run
 * to completion before the result is combined.
 */
export function credentialsMatch(username: string, password: string): boolean {
  const credentials = authConfig();
  if (!credentials.configured) return false;
  const userOk = timingSafeEqualText(username, credentials.username);
  const passwordOk = timingSafeEqualText(password, credentials.password);
  return userOk && passwordOk;
}

function pruneLoginFailures(key: string, now: number): number[] {
  const failures = (loginFailures.get(key) ?? []).filter(
    (at) => now - at < LOGIN_WINDOW_MS,
  );
  if (failures.length === 0) loginFailures.delete(key);
  else loginFailures.set(key, failures);
  return failures;
}

/** True when this key has exhausted its failed-login budget in the window. */
export function isLoginThrottled(
  key: string,
  now: number = Date.now(),
): boolean {
  return pruneLoginFailures(key, now).length >= LOGIN_MAX_FAILURES;
}

export function recordLoginFailure(
  key: string,
  now: number = Date.now(),
): void {
  const failures = pruneLoginFailures(key, now);
  failures.push(now);
  loginFailures.set(key, failures);
}

export function clearLoginFailures(key: string): void {
  loginFailures.delete(key);
}

/** A stable throttle key from the submitted username and the client chain. */
export function loginAttemptKey(username: string, request: Request): string {
  const forwarded =
    request.headers.get("x-forwarded-for") ??
    request.headers.get("x-real-ip") ??
    "local";
  const client = forwarded.split(",")[0]?.trim() || "local";
  return `${client}|${username.trim().toLowerCase()}`;
}
