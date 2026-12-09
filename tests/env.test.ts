import { afterEach, describe, expect, it, vi } from "vitest";

async function loadEnv() {
  vi.resetModules();
  return import("../src/lib/env");
}

describe("env parsing", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("falls back to the default port on garbage input", async () => {
    vi.stubEnv("PACKETPILOT_PORT", "not-a-port");
    const env = await loadEnv();
    expect(env.PORT).toBe(3737);
  });

  it("falls back when the port is out of range", async () => {
    vi.stubEnv("PACKETPILOT_PORT", "70000");
    const env = await loadEnv();
    expect(env.PORT).toBe(3737);
  });

  it("accepts a valid port and floors fractional values", async () => {
    vi.stubEnv("PACKETPILOT_PORT", "8080.9");
    const env = await loadEnv();
    expect(env.PORT).toBe(8080);
  });

  it("never produces a zero or NaN run timeout", async () => {
    vi.stubEnv("PACKETPILOT_RUN_TIMEOUT_MS", "0");
    expect((await loadEnv()).RUN_TIMEOUT_MS).toBe(900_000);

    vi.stubEnv("PACKETPILOT_RUN_TIMEOUT_MS", "120000");
    expect((await loadEnv()).RUN_TIMEOUT_MS).toBe(120_000);
  });
});
