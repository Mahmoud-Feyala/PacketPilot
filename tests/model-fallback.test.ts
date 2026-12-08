import { describe, expect, it } from "vitest";
import {
  isFreeCost,
  isUsageLimitError,
  messageUsageLimit,
  ModelFallbackRouter,
  parseFallbackModels,
  parseModelRef,
  pickAutoFallbacks,
  type ModelRef,
} from "../src/lib/opencode/fallback";

const primary: ModelRef = { providerID: "opencode", modelID: "deepseek-v4.1-flash-free" };

describe("isUsageLimitError", () => {
  it("detects the OpenCode free-usage message", () => {
    expect(
      isUsageLimitError(
        "Free usage limit reached. Connect a provider or subscribe to OpenCode Go to keep going, or switch models.",
      ),
    ).toBe(true);
  });

  it("detects limit errors as Error objects and nested API errors", () => {
    expect(isUsageLimitError(new Error("Usage limit exceeded"))).toBe(true);
    expect(
      isUsageLimitError({ error: { message: "free usage limit reached" } }),
    ).toBe(true);
    expect(
      isUsageLimitError({ data: { message: "Quota exceeded for this model" } }),
    ).toBe(true);
    expect(isUsageLimitError({ message: "Insufficient balance" })).toBe(true);
  });

  it("does not flag unrelated failures", () => {
    expect(isUsageLimitError("Tool pt_bridge_status failed.")).toBe(false);
    expect(isUsageLimitError("Rate limit exceeded, retry in 2s")).toBe(false);
    expect(isUsageLimitError(new Error("Packet Tracer is not connected."))).toBe(
      false,
    );
    expect(isUsageLimitError(undefined)).toBe(false);
    expect(isUsageLimitError(null)).toBe(false);
  });

  it("finds limit errors on message records", () => {
    expect(
      messageUsageLimit([{}, { error: "Free usage limit reached" }]),
    ).toBe(true);
    expect(messageUsageLimit([{}, { error: "boom" }])).toBe(false);
    expect(messageUsageLimit([])).toBe(false);
  });
});

describe("parseModelRef / parseFallbackModels", () => {
  it("parses provider/model and bare model ids", () => {
    expect(parseModelRef("anthropic/claude-x")).toEqual({
      providerID: "anthropic",
      modelID: "claude-x",
    });
    expect(parseModelRef("some-model")).toEqual({
      providerID: "opencode",
      modelID: "some-model",
    });
    expect(parseModelRef("opencode/deepseek-v4.1-flash-free")).toEqual(primary);
  });

  it("rejects empty provider or model parts", () => {
    expect(parseModelRef("")).toBeNull();
    expect(parseModelRef("  ")).toBeNull();
    expect(parseModelRef("opencode/")).toBeNull();
    expect(parseModelRef("/model")).toBeNull();
  });

  it("parses a comma list, trims, and de-duplicates", () => {
    expect(
      parseFallbackModels(
        " anthropic/claude-x , opencode/a , anthropic/claude-x, b ",
      ),
    ).toEqual([
      { providerID: "anthropic", modelID: "claude-x" },
      { providerID: "opencode", modelID: "a" },
      { providerID: "opencode", modelID: "b" },
    ]);
    expect(parseFallbackModels("")).toEqual([]);
  });
});

describe("isFreeCost", () => {
  it("treats missing or empty cost as free", () => {
    expect(isFreeCost(undefined)).toBe(true);
    expect(isFreeCost([])).toBe(true);
  });

  it("treats all-zero tiers as free and any paid tier as not free", () => {
    expect(isFreeCost([{ input: 0, output: 0 }])).toBe(true);
    expect(
      isFreeCost([
        { input: 0, output: 0 },
        { input: 0.5, output: 0 },
      ]),
    ).toBe(false);
  });
});

describe("pickAutoFallbacks", () => {
  const catalog = [
    // The current model itself.
    { providerID: "opencode", modelID: "deepseek-v4.1-flash-free", status: "active", enabled: true, cost: [], capabilities: { tools: true } },
    // Free, same provider — eligible.
    { providerID: "opencode", modelID: "other-free", status: "active", enabled: true, cost: [{ input: 0, output: 0 }], capabilities: { tools: true } },
    // Paid — excluded.
    { providerID: "opencode", modelID: "paid", status: "active", enabled: true, cost: [{ input: 1, output: 2 }], capabilities: { tools: true } },
    // Disabled / deprecated / tool-less — excluded.
    { providerID: "opencode", modelID: "off", status: "active", enabled: false, cost: [], capabilities: { tools: true } },
    { providerID: "opencode", modelID: "old", status: "deprecated", enabled: true, cost: [], capabilities: { tools: true } },
    { providerID: "opencode", modelID: "no-tools", status: "active", enabled: true, cost: [], capabilities: { tools: false } },
    // Free, other provider — eligible, after same-provider entries.
    { providerID: "anthropic", modelID: "claude-free", status: "active", enabled: true, cost: [], capabilities: { tools: true } },
    // Pinned fallback — excluded from auto-discovery.
    { providerID: "opencode", modelID: "pinned", status: "active", enabled: true, cost: [], capabilities: { tools: true } },
    // Duplicate catalog row — de-duplicated.
    { providerID: "opencode", modelID: "other-free", status: "active", enabled: true, cost: [], capabilities: { tools: true } },
  ];

  it("returns free tool-capable models, same provider first, without the current or pinned ones", () => {
    expect(
      pickAutoFallbacks(catalog, primary, [
        { providerID: "opencode", modelID: "pinned" },
      ]),
    ).toEqual([
      { providerID: "opencode", modelID: "other-free" },
      { providerID: "anthropic", modelID: "claude-free" },
    ]);
  });
});

describe("ModelFallbackRouter", () => {
  it("walks the chain once, tracks attempts, and ends at null", async () => {
    const a: ModelRef = { providerID: "opencode", modelID: "a" };
    const b: ModelRef = { providerID: "anthropic", modelID: "b" };
    const loads: ModelRef[] = [];
    const router = new ModelFallbackRouter(primary, async (current) => {
      loads.push(current);
      return [a, b];
    });

    expect(router.current).toEqual(primary);
    expect(await router.next()).toEqual(a);
    expect(router.current).toEqual(a);
    expect(await router.next()).toEqual(b);
    expect(await router.next()).toBeNull();
    expect(router.attempts).toBe(2);
    expect(router.tried).toEqual([a, b]);
    // The chain is loaded exactly once, against the starting model.
    expect(loads).toEqual([primary]);
  });

  it("survives a failing chain loader", async () => {
    const router = new ModelFallbackRouter(primary, async () => {
      throw new Error("catalog unavailable");
    });
    expect(await router.next()).toBeNull();
    expect(router.attempts).toBe(0);
  });
});
