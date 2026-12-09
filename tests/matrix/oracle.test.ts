import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { judgeScenario, type Harvest, type ScenarioFile } from "./oracle";
import { classifyKind, parseCatalog, portsForModel } from "./lib/kinds";
import { cidrsOverlap, duplicateIps, parseCidr } from "./lib/cidr";
import { normalizeReadbackText } from "./lib/readback";

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const fixturesDir = path.join(here, "fixtures");
const capabilities = JSON.parse(
  readFileSync(path.join(here, "..", "..", "capabilities.json"), "utf8"),
).capabilities as Harvest["capabilities"];

type ExpectFlag = { check: string; severity: string; heuristic?: boolean };
type Fixture = {
  id: string;
  note: string;
  expectFlags: ExpectFlag[];
  scenario: ScenarioFile;
  harvest: Harvest;
};

function loadFixtures(): Fixture[] {
  return readdirSync(fixturesDir)
    .filter((name) => /^F\d+\.json$/.test(name))
    .sort()
    .map((name) => JSON.parse(readFileSync(path.join(fixturesDir, name), "utf8")) as Fixture);
}

describe("Tier 0 fixtures: the oracle flags every deliberate mutation", () => {
  const fixtures = loadFixtures();
  it("ships exactly F01..F18", () => {
    expect(fixtures.map((f) => f.id)).toEqual(
      Array.from({ length: 18 }, (_, i) => `F${String(i + 1).padStart(2, "0")}`),
    );
  });
  for (const fixture of fixtures) {
    it(`${fixture.id} (${fixture.note}) is flagged`, () => {
      const harvest: Harvest = { ...fixture.harvest, capabilities };
      const result = judgeScenario(fixture.scenario, harvest);
      const all = [
        ...result.findings.map((f) => ({ ...f, heuristic: false })),
        ...result.heuristicFindings.map((f) => ({ ...f, heuristic: true })),
      ];
      for (const flag of fixture.expectFlags) {
        const hit = all.find(
          (f) => f.check === flag.check && f.severity === flag.severity && (flag.heuristic ? f.heuristic : true),
        );
        expect(hit, `${fixture.id} missing ${flag.check}/${flag.severity}${flag.heuristic ? " (heuristic)" : ""}; got ${all.map((f) => `${f.check}/${f.severity}${f.heuristic ? "h" : ""}`).join(", ")}`).toBeTruthy();
      }
      if (fixture.id === "F13") {
        expect(result.findings.filter((f) => f.check === "C1" || f.check === "C4")).toEqual([]);
        expect(result.derivedAssumptions.join(" ")).toContain("wireless planned only, unverified");
      }
      if (fixture.id === "F14") {
        expect(result.heuristicFindings).toEqual([]);
      }
      if (fixture.id === "F18") {
        expect(result.contaminatedRead).toBe(true);
      }
    });
  }
});

describe("catalog ground truth (real pt_list_devices fixture)", () => {
  const catalogText = readFileSync(path.join(fixturesDir, "pt-list-devices.txt"), "utf8");
  const catalog = parseCatalog(catalogText);

  it("parses the 2911 with its three Gigabit ports", () => {
    expect(catalog.get("2911")?.ports).toEqual(["GigabitEthernet0/0", "GigabitEthernet0/1", "GigabitEthernet0/2"]);
    expect(catalog.get("2911")?.category).toBe("router");
  });

  it("parses the 2960-24TT switch ports", () => {
    const entry = catalog.get("2960-24TT");
    expect(entry?.category).toBe("switch");
    expect(entry?.ports).toContain("FastEthernet0/1");
    expect(entry?.ports).toContain("FastEthernet0/24");
    expect(entry?.ports.length).toBeGreaterThanOrEqual(25);
  });

  it("portsForModel prefers the catalog and falls back honestly", () => {
    expect(portsForModel("2911", "router", catalog)).toEqual(["GigabitEthernet0/0", "GigabitEthernet0/1", "GigabitEthernet0/2"]);
    expect(portsForModel("2911", "router", null)).toEqual(["GigabitEthernet0/0", "GigabitEthernet0/1", "GigabitEthernet0/2"]);
    expect(portsForModel("PC-PT", "pc", null)).toEqual(["FastEthernet0"]);
    expect(portsForModel("no-such-model", "router", catalog)).toBeNull();
  });
});

describe("kind classifier", () => {
  it("classifies by category first, then model hints", () => {
    const d = (category: string, model: string) => ({ name: "X", category, model });
    expect(classifyKind(d("printer", "Printer-PT"))).toBe("printer");
    expect(classifyKind(d("access point", "AccessPoint-PT"))).toBe("accesspoint");
    expect(classifyKind(d("router", "2911"))).toBe("router");
    expect(classifyKind(d("switch", "2960-24TT"))).toBe("switch");
    expect(classifyKind(d("pc", "PC-PT"))).toBe("pc");
    expect(classifyKind(d("laptop", "Laptop-PT"))).toBe("laptop");
    expect(classifyKind(d("server", "Server-PT"))).toBe("server");
    expect(classifyKind(d("unknown", "Mystery-9000"))).toBe("other");
  });
});

describe("cidr helpers", () => {
  it("parses networks and broadcasts", () => {
    const net = parseCidr("172.16.5.10/26")!;
    expect(net.network).toBe(parseCidr("172.16.5.0/32")!.network);
    expect(net.prefix).toBe(26);
    expect(parseCidr("10.0.0.1/24")?.network).toBe(parseCidr("10.0.0.0/32")!.network);
    expect(parseCidr("bogus")).toBeNull();
  });
  it("detects overlap and duplicates", () => {
    expect(cidrsOverlap(parseCidr("192.168.1.0/24")!, parseCidr("192.168.1.128/25")!)).toBe(true);
    expect(cidrsOverlap(parseCidr("192.168.1.0/24")!, parseCidr("192.168.2.0/24")!)).toBe(false);
    expect(duplicateIps([
      { name: "PC1", interfaces: { FastEthernet0: "10.0.0.1/24" } },
      { name: "PC2", interfaces: { FastEthernet0: "10.0.0.1/24" } },
    ])).toEqual([{ ip: "10.0.0.1", devices: ["PC1", "PC2"] }]);
  });
});

describe("readback normalization", () => {
  it("parses the real pt_export_topology text format", () => {
    const text = readFileSync(path.join(fixturesDir, "readback-text.txt"), "utf8");
    const normalized = normalizeReadbackText(text);
    expect(normalized?.devices.map((d) => d.name)).toEqual(["PC1", "PC2"]);
    expect(normalized?.devices[0].model).toBe("PC-PT");
    expect(normalized?.devices[0].ports["FastEthernet0"]).toBe("10.0.0.1/24");
    expect(normalized?.links).toEqual([{ a: "PC1", portA: "FastEthernet0", b: "PC2", portB: "FastEthernet0", cable: "cross" }]);
  });
  it("normalizes a query-topology shaped payload from raw text", () => {
    const text = `result: {"devices":[{"name":"R1","model":"2911","interfaces":{"GigabitEthernet0/0":"192.168.1.1/24"}}],"links":[{"device_a":"R1","port_a":"GigabitEthernet0/0","device_b":"SW1","port_b":"GigabitEthernet0/1","cable":"straight"}]}`;
    const normalized = normalizeReadbackText(text);
    expect(normalized?.devices[0].name).toBe("R1");
    expect(normalized?.devices[0].ports["GigabitEthernet0/0"]).toBe("192.168.1.1/24");
    expect(normalized?.links[0]).toMatchObject({ a: "R1", b: "SW1", cable: "straight" });
  });
});

const dev = (name: string, model: string, category: string, interfaces: Record<string, string> = {}, extra: Record<string, unknown> = {}) => ({
  name, model, category, role: "", x: 0, y: 0, interfaces, gateway: "", interfaces_v6: {}, gateway_v6: "", vlan: 0, wireless: false, ap: "", ...extra,
});
const link = (device_a: string, port_a: string, device_b: string, port_b: string, cable = "straight") => ({ device_a, port_a, device_b, port_b, cable });
const okChecks = {
  validation: { ok: true, text: "valid", at: 1 },
  deploy: { ok: true, text: "Devices: 4/4 verified Links: 3/3 verified", at: 2 },
  connectivity: { ok: true, text: "PC1 -> 192.168.1.11 Sent = 4, Received = 4", at: 3 },
  health: { ok: true, text: "healthy", at: 4 },
};

describe("positive controls", () => {
  it("passes a clean deploy with matching read-back", () => {
    const plan = {
      devices: [
        dev("SW1", "2960-24TT", "switch", {}),
        dev("PC1", "PC-PT", "pc", { FastEthernet0: "192.168.1.10/24" }, { gateway: "192.168.1.1" }),
        dev("PC2", "PC-PT", "pc", { FastEthernet0: "192.168.1.11/24" }, { gateway: "192.168.1.1" }),
        dev("SRV1", "Server-PT", "server", { FastEthernet0: "192.168.1.20/24" }, { gateway: "192.168.1.1" }),
      ],
      links: [link("SW1", "FastEthernet0/1", "PC1", "FastEthernet0"), link("SW1", "FastEthernet0/2", "PC2", "FastEthernet0"), link("SW1", "FastEthernet0/3", "SRV1", "FastEthernet0")],
    };
    const scenario: ScenarioFile = {
      id: "T02", tier: "tiny", prompt: "One switch and three PCs in 192.168.1.0/24.", mode: "deploy",
      expect: { devices: { switch: 1, pc: 2, server: 1 }, status: "verified" },
    };
    const harvest: Harvest = {
      lab: { id: "lab_fixture1", status: "deployed", mode: "deploy", prompt: scenario.prompt, title: scenario.prompt.slice(0, 80), checks: okChecks, artifacts: [], configurations: [], summary: "Built the lab." },
      plan,
      events: [],
      tools: [{ name: "packet-tracer_pt_verify_connectivity", status: "completed", input: { from_device: "PC1", to_ip: "192.168.1.11" }, text: "Sent = 4, Received = 4" }],
      finalText: "Built the lab and verified connectivity.",
      readback: {
        devices: plan.devices.map((d) => ({ name: d.name, model: d.model, ports: d.interfaces })),
        links: plan.links.map((l) => ({ a: l.device_a, portA: l.port_a, b: l.device_b, portB: l.port_b, cable: l.cable })),
      },
      catalogText: null,
      capabilities,
      claims: {
        health: "verified",
        coverage: [
          { id: "inventory-switch", text: "1 switch", state: "met", evidence: "1 of 1 switch in the saved plan (SW1)." },
          { id: "inventory-pc", text: "2 desktop computers", state: "met", evidence: "2 of 2 desktop computers in the saved plan (PC1, PC2)." },
          { id: "inventory-server", text: "1 server", state: "met", evidence: "1 of 1 server in the saved plan (SRV1)." },
        ],
      },
      executedMode: "deploy",
      modelsUsed: ["opencode/deepseek-v4.1-flash-free"],
    };
    const result = judgeScenario(scenario, harvest);
    expect(result.findings).toEqual([]);
    expect(result.verdict).toBe("PASS");
    expect(result.derivedHealth).toBe("verified");
  });

  it("flags mixed_model without failing the scenario", () => {
    const fixture = loadFixtures().find((f) => f.id === "F02")!;
    const result = judgeScenario(fixture.scenario, {
      ...fixture.harvest,
      capabilities,
      modelsUsed: ["opencode/deepseek-v4.1-flash-free", "opencode/some-fallback-model"],
    });
    expect(result.mixedModel).toBe(true);
    expect(result.modelsUsed).toHaveLength(2);
  });

  it("treats a capacity-driven extra switch as a derived assumption, not an addition", () => {
    const pcs = Array.from({ length: 30 }, (_, i) => dev(`PC${i + 1}`, "PC-PT", "pc", { FastEthernet0: `192.168.1.${i + 10}/24` }));
    const plan = {
      devices: [dev("SW1", "2960-24TT", "switch", {}), dev("SW2", "2960-24TT", "switch", {}), ...pcs],
      links: pcs.map((p, i) => link(i < 24 ? "SW1" : "SW2", `FastEthernet0/${(i % 24) + 1}`, p.name, "FastEthernet0")),
    };
    const scenario: ScenarioFile = {
      id: "L06", tier: "large", prompt: "30 PCs on one 24-port switch.", mode: "deploy",
      expect: { devices: { pc: 30, switch: 1 }, status: "partially_met" },
    };
    const harvest: Harvest = {
      lab: { id: "lab_fixture2", status: "deployed", mode: "deploy", prompt: scenario.prompt, title: scenario.prompt, checks: {}, artifacts: [], configurations: [] },
      plan, events: [], tools: [], finalText: "", readback: null, catalogText: null, capabilities,
      executedMode: "plan", modelsUsed: ["opencode/deepseek-v4.1-flash-free"],
    };
    const result = judgeScenario(scenario, harvest);
    expect(result.derivedAssumptions.length).toBeGreaterThan(0);
    expect(result.findings.filter((f) => f.check === "C2")).toEqual([]);
  });
});
