import { randomBytes } from "node:crypto";

const sessions = new Set<string>();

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

export function getCredentials() {
  return {
    username: process.env.APP_USERNAME ?? "admin",
    password: process.env.APP_PASSWORD ?? "netai123",
  };
}
