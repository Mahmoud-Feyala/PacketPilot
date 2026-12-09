import { describe, expect, it } from "vitest";
import {
  clearLoginFailures,
  createSession,
  credentialsMatch,
  destroySession,
  isLoginThrottled,
  isSessionValid,
  LOGIN_MAX_FAILURES,
  LOGIN_WINDOW_MS,
  recordLoginFailure,
  SESSION_TTL_MS,
  sessionTokenFromCookieHeader,
  timingSafeEqualText,
} from "../src/lib/auth";

describe("sessions", () => {
  it("validates a fresh session and rejects unknown tokens", () => {
    const token = createSession(1_000);
    expect(isSessionValid(token, 1_000)).toBe(true);
    expect(isSessionValid("forged-token", 1_000)).toBe(false);
    expect(isSessionValid(undefined, 1_000)).toBe(false);
  });

  it("expires sessions server-side at the TTL, not just in the cookie", () => {
    const token = createSession(0);
    expect(isSessionValid(token, SESSION_TTL_MS - 1)).toBe(true);
    expect(isSessionValid(token, SESSION_TTL_MS)).toBe(false);
  });

  it("destroyed sessions no longer validate", () => {
    const token = createSession(5_000);
    destroySession(token);
    expect(isSessionValid(token, 5_000)).toBe(false);
  });

  it("validates without a server-side entry, so sessions survive a restart", () => {
    const token = createSession(10_000);
    const other = createSession(10_000);
    destroySession(other);
    // The surviving token needs no store entry (there is none): revoking
    // one session, or restarting the process, must not invalidate it.
    expect(isSessionValid(token, 10_000)).toBe(true);
    expect(isSessionValid(token, 10_000)).toBe(true);
  });

  it("rejects tampered tokens (forged expiry, nonce or signature)", () => {
    const token = createSession(1_000);
    const [expires, nonce, signature] = token.split(".");
    expect(
      isSessionValid(`${Number(expires) + 100_000}.${nonce}.${signature}`, 1_000),
    ).toBe(false);
    expect(isSessionValid(`${expires}.forgednonce.${signature}`, 1_000)).toBe(false);
    const flipped = `${signature.startsWith("A") ? "B" : "A"}${signature.slice(1)}`;
    expect(isSessionValid(`${expires}.${nonce}.${flipped}`, 1_000)).toBe(false);
    expect(isSessionValid(`${expires}.${nonce}`, 1_000)).toBe(false);
    expect(isSessionValid(`${expires}.${nonce}.${signature}.extra`, 1_000)).toBe(false);
  });
});

describe("sessionTokenFromCookieHeader", () => {
  it("finds the session cookie among others", () => {
    expect(
      sessionTokenFromCookieHeader("theme=dark; netai_session=abc123; x=1"),
    ).toBe("abc123");
    expect(sessionTokenFromCookieHeader("theme=dark")).toBeUndefined();
    expect(sessionTokenFromCookieHeader(null)).toBeUndefined();
  });
});

describe("timingSafeEqualText", () => {
  it("matches equal text and rejects different or different-length text", () => {
    expect(timingSafeEqualText("netai123", "netai123")).toBe(true);
    expect(timingSafeEqualText("netai123", "netai124")).toBe(false);
    expect(timingSafeEqualText("short", "a much longer candidate")).toBe(false);
    expect(timingSafeEqualText("", "")).toBe(true);
  });
});

describe("credentialsMatch", () => {
  it("accepts the configured development credentials", () => {
    // Vitest runs with NODE_ENV=test, so the dev fallback is active.
    expect(credentialsMatch("admin", "netai123")).toBe(true);
  });

  it("rejects wrong passwords and wrong usernames", () => {
    expect(credentialsMatch("admin", "wrong")).toBe(false);
    expect(credentialsMatch("someone", "netai123")).toBe(false);
  });
});

describe("login throttling", () => {
  it("throttles after LOGIN_MAX_FAILURES failures inside the window", () => {
    const key = `test-throttle-${Date.now()}`;
    const now = 100_000;
    for (let i = 0; i < LOGIN_MAX_FAILURES - 1; i += 1) {
      recordLoginFailure(key, now);
    }
    expect(isLoginThrottled(key, now)).toBe(false);
    recordLoginFailure(key, now);
    expect(isLoginThrottled(key, now)).toBe(true);
    // Failures older than the window no longer count.
    expect(isLoginThrottled(key, now + LOGIN_WINDOW_MS)).toBe(false);
    clearLoginFailures(key);
    expect(isLoginThrottled(key, now)).toBe(false);
  });
});
