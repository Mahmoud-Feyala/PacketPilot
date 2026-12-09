import { describe, expect, it } from "vitest";
import { buildRunPrompt } from "../src/lib/agent/prompt";
import { extractPlanJson, parsePlan, planCounts } from "../src/lib/plan/schema";

const plan = {
  name: "two_lans",
  devices: [
    {
      name: "R1",
      model: "2911",
      category: "router",
      role: "edge_router",
      x: 100,
      y: 50,
      interfaces: { "GigabitEthernet0/0": "192.168.10.1/24" },
      gateway: "",
      interfaces_v6: {},
      gateway_v6: "",
      vlan: 0,
      wireless: false,
      ap: "",
    },
    {
      name: "PC1",
      model: "PC-PT",
      category: "pc",
      role: "end_host",
      x: 60,
      y: 300,
      interfaces: { "FastEthernet0": "192.168.10.10/24" },
      gateway: "192.168.10.1",
      interfaces_v6: {},
      gateway_v6: "",
      vlan: 10,
      wireless: false,
      ap: "",
    },
    {
      name: "Power Distribution Device0",
      model: "Power Distribution Device",
      category: "power",
      x: 0,
      y: 0,
      interfaces: {},
      gateway: "",
      interfaces_v6: {},
      gateway_v6: "",
      vlan: 0,
      wireless: false,
      ap: "",
    },
  ],
  links: [
    {
      device_a: "R1",
      port_a: "GigabitEthernet0/0",
      device_b: "PC1",
      port_b: "FastEthernet0",
      cable: "straight",
    },
  ],
};

describe("parsePlan", () => {
  it("extracts a plan wrapped in prose and fences", () => {
    const text = `Here is the plan:\n\`\`\`json\n${JSON.stringify(plan)}\n\`\`\`\nDone.`;
    const result = parsePlan(text);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.plan.devices).toHaveLength(3);
  });

  it("rejects text without a topology object", () => {
    const result = parsePlan("No plan here.");
    expect(result).toEqual({
      ok: false,
      reason: "No topology JSON found in tool output.",
    });
  });

  it("rejects a plan with no devices", () => {
    expect(extractPlanJson('{"devices": []}')).toBeNull();
  });

  it("ignores braces inside strings", () => {
    const text = JSON.stringify({ ...plan, name: "a { brace }" });
    const result = parsePlan(text);
    expect(result.ok).toBe(true);
  });
});

describe("planCounts", () => {
  it("filters power distribution devices", () => {
    const result = parsePlan(JSON.stringify(plan));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(planCounts(result.plan)).toMatchObject({
      devices: 2,
      routers: 1,
      pcs: 1,
      links: 1,
      vlans: 1,
    });
  });

  describe("buildRunPrompt", () => {
    it("requests a saved project only after a deploy-mode verification", () => {
      const prompt = buildRunPrompt({
        labId: "lab_1234abcd",
        mode: "deploy",
        request: "Build a small office network.",
      });

      expect(prompt).toContain("pt_save_project");
      expect(prompt).toContain("lab_1234abcd.pkt");
      expect(prompt).toContain("Do not save if any verification failed.");
    });

    it("keeps addressing static and forbids inventing extras", () => {
      const prompt = buildRunPrompt({
        labId: "lab_1234abcd",
        mode: "deploy",
        request: "2 switches, 4 PCs on each switch, static addresses.",
      });

      expect(prompt).toContain("dhcp false");
      expect(prompt).not.toContain("dhcp true");
      expect(prompt).toContain("THE REQUEST IS THE WHOLE SPEC");
      expect(prompt).toContain("Never add a device, interface, subnet, VLAN, service");
      expect(prompt).toContain("Never leave a switch or LAN empty");
      expect(prompt).toContain("Turn DHCP on only when the REQUEST");
    });

    it("runs every ping the plan validations ask for, not just one", () => {
      const prompt = buildRunPrompt({
        labId: "lab_1234abcd",
        mode: "deploy",
        request: "Build a network with a server.",
      });

      expect(prompt).toContain("EVERY ping the validated plan asks for");
      expect(prompt).toContain("Never skip a requested ping");
      expect(prompt).toContain("never stop after the");
      expect(prompt).toContain("check_type \"ping\"");
    });

    it("does not request a project save in plan-only mode", () => {
      const prompt = buildRunPrompt({
        labId: "lab_1234abcd",
        mode: "plan",
        request: "Plan a small office network.",
      });

      expect(prompt).not.toContain("pt_save_project");
    });
  });
});
