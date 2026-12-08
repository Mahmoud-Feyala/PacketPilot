import { describe, expect, it } from "vitest";
import { buildReport } from "../src/lib/lab/report";
import { LabSchema, type Lab } from "../src/lib/lab/schema";

const lab: Lab = {
  id: "lab_0000abcd",
  title: "Two LANs",
  prompt: "Two LANs with one router and DHCP.",
  mode: "deploy",
  status: "deployed",
  demo: false,
  createdAt: 1,
  updatedAt: 2,
  plan: {
    name: "two_lans",
    devices: [
      {
        name: "R1",
        model: "2911",
        category: "router",
        role: "edge_router",
        x: 0,
        y: 0,
        interfaces: { "GigabitEthernet0/0": "192.168.10.1/24" },
        gateway: "",
        interfaces_v6: {},
        gateway_v6: "",
        vlan: 0,
        wireless: false,
        ap: "",
      },
    ],
    links: [],
    modules: [],
    vlans: [],
    trunks: [],
    access_ports: [],
    subinterfaces: [],
    validations: [],
  },
  checks: {
    validation: { ok: true, text: '{"valid": true}', at: 1 },
    deploy: { ok: true, text: "Devices: 4/4 verified", at: 2 },
    connectivity: { ok: true, text: "CONNECTIVITY OK 0% loss", at: 3 },
    health: { ok: true, text: '{"healthy": true}', at: 4 },
  },
  artifacts: [],
  configurations: [],
  notes: ["Requested 2 routers, plan has 1."],
  summary: "Deployed and verified.",
  cancelRequested: false,
};

describe("buildReport", () => {
  it("builds a concise walkthrough instead of printing raw tool results", () => {
    const markdown = buildReport(lab);
    expect(markdown).toContain("| R1 | 2911 | edge_router | — |");
    expect(markdown).toContain("## Step-by-step configuration");
    expect(markdown).toContain("Result: **Passed**.");
    expect(markdown).toContain("CONNECTIVITY OK 0% loss");
    expect(markdown).not.toContain("## Live verification");
    expect(markdown).not.toContain("## Verification summary");
    expect(markdown).not.toContain("Validation & live results");
    expect(markdown).not.toContain("Network services and configuration");
    expect(markdown).not.toContain("Devices: 4/4 verified");
    expect(markdown).not.toContain('"valid": true');
  });

  it("never claims live checks for a plan-only run", () => {
    const markdown = buildReport({
      ...lab,
      mode: "plan",
      status: "planned",
      checks: { validation: lab.checks.validation },
    });
    expect(markdown).toContain("Result: **Not run**.");
    expect(markdown).not.toContain("CONNECTIVITY OK");
    expect(markdown).not.toContain('{"valid": true}');
  });

  it("shows an explicit note when no plan exists", () => {
    const markdown = buildReport({ ...lab, plan: null, status: "failed" });
    expect(markdown).toContain("_No validated plan was produced._");
  });

  it("loads older saved labs without configuration metadata", () => {
    const parsed = LabSchema.parse({ ...lab, configurations: undefined });
    expect(parsed.configurations).toEqual([]);
  });

  it("clearly identifies demo checks as recorded sample data", () => {
    const markdown = buildReport({ ...lab, demo: true });
    expect(markdown).toContain("Recorded demo data");
    expect(markdown).toContain("not a live Packet Tracer deployment from this session");
    expect(markdown).not.toContain("Deployed and verified.");
  });

  it("includes local topology and ping screenshots in the walkthrough", () => {
    const markdown = buildReport({
      ...lab,
      artifacts: [
        {
          name: "topology.png",
          file: "topology.png",
          bytes: 1024,
          at: 5,
          purpose: "topology",
        },
        {
          name: "ping.png",
          file: "ping.png",
          bytes: 2048,
          at: 6,
          purpose: "connectivity",
        },
      ],
    });
    expect(markdown).toContain("![Packet Tracer topology](./artifacts/topology.png)");
    expect(markdown).toContain("![Successful ping test](./artifacts/ping.png)");
    expect(markdown).toContain("## Executive summary");
  });

  it("labels captured running configs separately from generated references", () => {
    const markdown = buildReport({
      ...lab,
      configurations: [
        {
          device: "R1",
          source: "running",
          status: "completed",
          text: "interface GigabitEthernet0/0\n ip address 192.168.10.1 255.255.255.0",
          at: 3,
        },
      ],
      artifacts: [
        {
          name: "R1-config.png",
          file: "R1-config.png",
          bytes: 2048,
          at: 4,
          purpose: "configuration",
          device: "R1",
        },
      ],
    });
    expect(markdown).toContain("### 2. R1 configuration");
    expect(markdown).toContain("Captured from the device's running configuration");
    expect(markdown).toContain("ip address 192.168.10.1 255.255.255.0");
    expect(markdown).toContain("![R1 running configuration](./artifacts/R1-config.png)");
  });
});
