import { describe, expect, it } from "vitest";
import {
  capFallbackChain,
  fallbackTier,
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

  it("detects a deprecated or removed model so the run switches instead of failing", () => {
    expect(
      isUsageLimitError(
        "Model tinsel-alpha-free has been deprecated. Use muse-ember-1.1-free instead.",
      ),
    ).toBe(true);
    expect(isUsageLimitError("model foo-bar is no longer available")).toBe(true);
    expect(isUsageLimitError(new Error("Model not found: opencode/gone-free"))).toBe(true);
  });

  it("detects upstream unavailability so the run switches instead of failing", () => {
    expect(isUsageLimitError("Upstream request failed: Model is unavailable.")).toBe(true);
    expect(
      isUsageLimitError({ error: { message: "Upstream request failed: Model is unavailable." } }),
    ).toBe(true);
    // A non-model unavailability (device/tool side) must not trigger a switch.
    expect(isUsageLimitError("Device is unavailable in Packet Tracer.")).toBe(false);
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

  it("orders tiers: OpenCode DeepSeek, other OpenCode free, other providers, OpenRouter last", () => {
    const shuffled = [
      { providerID: "openrouter", modelID: "meta-llama/llama-3.3-70b-instruct:free", status: "active", enabled: true, cost: [{ input: 0, output: 0 }], capabilities: { tools: true } },
      { providerID: "openrouter", modelID: "openai/gpt-5-paid", status: "active", enabled: true, cost: [], capabilities: { tools: true } },
      { providerID: "groq", modelID: "llama-groq-free", status: "active", enabled: true, cost: [], capabilities: { tools: true } },
      { providerID: "opencode", modelID: "gpt-5-nano-free", status: "active", enabled: true, cost: [{ input: 0, output: 0 }], capabilities: { tools: true } },
      { providerID: "opencode", modelID: "deepseek-v4-flash-free", status: "active", enabled: true, cost: [{ input: 0, output: 0 }], capabilities: { tools: true } },
      { providerID: "openrouter", modelID: "deepseek/deepseek-chat-v3:free", status: "active", enabled: true, cost: [], capabilities: { tools: true } },
    ];
    const current: ModelRef = { providerID: "anthropic", modelID: "claude-x" };
    // The catalog has OpenRouter rows but no router row, so
    // `openrouter/free` is synthesized as the final last resort.
    expect(pickAutoFallbacks(shuffled, current, [])).toEqual([
      { providerID: "opencode", modelID: "deepseek-v4-flash-free" },
      { providerID: "opencode", modelID: "gpt-5-nano-free" },
      { providerID: "groq", modelID: "llama-groq-free" },
      { providerID: "openrouter", modelID: "meta-llama/llama-3.3-70b-instruct:free" },
      { providerID: "openrouter", modelID: "deepseek/deepseek-chat-v3:free" },
      { providerID: "openrouter", modelID: "free" },
    ]);
    expect(fallbackTier({ providerID: "opencode", modelID: "deepseek-x" })).toBe(1);
    expect(fallbackTier({ providerID: "opencode", modelID: "other" })).toBe(2);
    expect(fallbackTier({ providerID: "groq", modelID: "x" })).toBe(3);
    // DeepSeek on OpenRouter is still an OpenRouter tier, before the router.
    expect(fallbackTier({ providerID: "openrouter", modelID: "deepseek/x:free" })).toBe(4);
    expect(fallbackTier({ providerID: "openrouter", modelID: "free" })).toBe(5);
  });

  it("offers the Free Models Router once, last, and only when OpenRouter is in the catalog", () => {
    const withRouterRow = [
      { providerID: "openrouter", modelID: "free", status: "active", enabled: true, cost: [], capabilities: { tools: true } },
      { providerID: "openrouter", modelID: "x/y:free", status: "active", enabled: true, cost: [], capabilities: { tools: true } },
    ];
    expect(pickAutoFallbacks(withRouterRow, primary, [])).toEqual([
      { providerID: "openrouter", modelID: "x/y:free" },
      { providerID: "openrouter", modelID: "free" },
    ]);
    // No OpenRouter provider anywhere: no synthesized router.
    expect(
      pickAutoFallbacks(
        [{ providerID: "groq", modelID: "g", status: "active", enabled: true, cost: [], capabilities: { tools: true } }],
        primary,
        [],
      ),
    ).toEqual([{ providerID: "groq", modelID: "g" }]);
    // Pinned/current router is not duplicated by synthesis.
    expect(
      pickAutoFallbacks(withRouterRow, primary, [
        { providerID: "openrouter", modelID: "free" },
      ]),
    ).toEqual([{ providerID: "openrouter", modelID: "x/y:free" }]);
  });
});

describe("capFallbackChain", () => {
  const router: ModelRef = { providerID: "openrouter", modelID: "free" };
  const chain: ModelRef[] = [
    { providerID: "opencode", modelID: "deepseek-next-free" },
    { providerID: "opencode", modelID: "free-a" },
    { providerID: "opencode", modelID: "free-b" },
    { providerID: "groq", modelID: "free-c" },
    { providerID: "openrouter", modelID: "x/y:free" },
    router,
  ];

  it("keeps the full chain when it fits and slices plainly without a late router", () => {
    expect(capFallbackChain(chain, 6)).toEqual(chain);
    expect(capFallbackChain(chain.slice(0, 4), 3)).toEqual(chain.slice(0, 3));
    expect(capFallbackChain(chain, 0)).toEqual([]);
  });

  it("reserves the final slot for the Free Models Router when tiers overflow the cap", () => {
    expect(capFallbackChain(chain, 3)).toEqual([chain[0], chain[1], router]);
    expect(capFallbackChain(chain, 5)).toEqual([...chain.slice(0, 4), router]);
    // Exactly one switch requested: first candidate keeps priority.
    expect(capFallbackChain(chain, 1)).toEqual([chain[0]]);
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
