import { describe, expect, it } from "vitest";
import {
  buildChecks,
  collectTools,
  extractConfigurations,
  extractPlan,
  extractSavedProjectPath,
  isBridgeConnected,
  isDeploymentVerified,
  isDuplicateNameFailure,
  isPlanValidated,
  lastAssistantText,
  type ToolRecord,
} from "../src/lib/agent/extract";
import { PlanSchema } from "../src/lib/plan/schema";
import { countNotes } from "../src/lib/agent/runtime";

const plan = {
  name: "lab",
  devices: [
    {
      name: "R1",
      model: "2911",
      category: "router",
      role: "edge_router",
      x: 0,
      y: 0,
      interfaces: { "GigabitEthernet0/0": "192.168.1.1/24" },
      gateway: "",
      interfaces_v6: {},
      gateway_v6: "",
      vlan: 0,
      wireless: false,
      ap: "",
    },
  ],
  links: [],
};

function tool(overrides: Partial<ToolRecord>): ToolRecord {
  return {
    callId: "call_1",
    name: "packet-tracer_pt_bridge_status",
    status: "completed",
    input: {},
    text: "",
    ...overrides,
  };
}

describe("buildChecks", () => {
  it("accepts the real success output from a verified deploy", () => {
    const { checks } = buildChecks([
      tool({ name: "packet-tracer_pt_live_deploy", text: "Topology deployed to Packet Tracer!\n  Commands sent: 11\n  Devices: 4/4 verified\n  Links: 3/3 verified" }),
      tool({ name: "packet-tracer_pt_verify_connectivity", text: "PC1 → 192.168.1.11: CONNECTIVITY OK\nPackets: Sent = 4, Received = 4, Lost = 0 (0% loss)," }),
      tool({ name: "packet-tracer_pt_health_check", text: '{"healthy":true,"down_links":[]}' }),
    ]);
    expect(checks.deploy?.ok).toBe(true);
    expect(checks.connectivity?.ok).toBe(true);
    expect(checks.health?.ok).toBe(true);
  });

  it("rejects a duplicate-name refusal that contains the word deployed", () => {
    const { checks } = buildChecks([
      tool({
        name: "packet-tracer_pt_live_deploy",
        text: "Not deployed: the canvas already has device(s) named R1, SW1. Deploying would create duplicates with the same names.",
      }),
    ]);
    expect(checks.deploy?.ok).toBe(false);
  });

  it("rejects a failed deploy even when its text says verified", () => {
    const { checks } = buildChecks([
      tool({
        name: "packet-tracer_pt_live_deploy",
        text: "Devices: 2/2 verified\nLinks: 0/1 verified\nError: link failed",
      }),
    ]);
    expect(checks.deploy?.ok).toBe(false);
  });

  it("requires a valid validation result, not just tool success", () => {
    const { checks } = buildChecks([
      tool({
        name: "packet-tracer_pt_validate_plan",
        text: '{"valid":false,"errors":["bad mask"]}',
      }),
    ]);
    expect(checks.validation?.ok).toBe(false);
  });

  it("marks connectivity as failed when every packet was lost", () => {
    const { checks } = buildChecks([
      tool({
        name: "packet-tracer_pt_verify_connectivity",
        text: "PC1 → 10.0.0.2: CONNECTIVITY FAILED\nLost = 4 (100% loss)",
      }),
    ]);
    expect(checks.connectivity?.ok).toBe(false);
  });

  it("does not mistake a disconnected bridge for a connected one", () => {
    expect(isBridgeConnected("CONNECTED")).toBe(true);
    expect(isBridgeConnected("NOT CONNECTED")).toBe(false);
    expect(isBridgeConnected("DISCONNECTED")).toBe(false);
    const { checks } = buildChecks([
      tool({
        name: "packet-tracer_pt_bridge_status",
        text: "NOT CONNECTED",
      }),
    ]);
    expect(checks.bridge?.ok).toBe(false);
  });

  it("identifies duplicate-name errors without relabeling other failures", () => {
    expect(isDuplicateNameFailure("Duplicate device names were found.")).toBe(true);
    expect(isDuplicateNameFailure("Could not configure interface.")).toBe(false);
  });

  it("does not accept healthy output from a failed health tool", () => {
    const { checks } = buildChecks([
      tool({
        name: "packet-tracer_pt_health_check",
        status: "error",
        text: '{"healthy":true}',
      }),
    ]);
    expect(checks.health?.ok).toBe(false);
  });

  it("collects a captured ping screenshot only from a completed host command", () => {
    const { screenshots } = buildChecks([
      tool({
        name: "packet-tracer_pt_verify_connectivity",
        text: "PC1 -> 192.168.1.11: CONNECTIVITY OK\nPackets: Sent = 4, Received = 4, Lost = 0 (0% loss)",
      }),
      tool({
        name: "packet-tracer_pt_host_command",
        input: { device: "PC1", command: "ping 192.168.1.11", capture: true },
        text: '{"result":{"path":"D:\\\\data\\\\artifacts\\\\labs_lab_0000abcd\\\\ping.png","bytes":1024,"output":"Reply from 192.168.1.11: bytes=32 time<1ms TTL=128"}}',
      }),
    ]);
    expect(screenshots).toEqual([
      {
        path: "D:\\data\\artifacts\\labs_lab_0000abcd\\ping.png",
        bytes: 1024,
        purpose: "connectivity",
      },
    ]);
  });

  it("associates running-config screenshots with the captured device", () => {
    const { screenshots } = buildChecks([
      tool({
        name: "packet-tracer_pt_cli",
        input: {
          device: "R1",
          commands: ["show running-config"],
          capture: true,
        },
        text: '{"result":{"path":"D:\\\\data\\\\artifacts\\\\labs_lab_0000abcd\\\\R1.png","bytes":2048}}',
      }),
    ]);
    expect(screenshots).toEqual([
      {
        path: "D:\\data\\artifacts\\labs_lab_0000abcd\\R1.png",
        bytes: 2048,
        purpose: "configuration",
        device: "R1",
      },
    ]);
  });
});

describe("buildChecks with a plan's requested pings", () => {
  const planWithTwoPings = PlanSchema.parse({
    ...plan,
    devices: [
      plan.devices[0],
      { name: "PC1", model: "PC-PT", category: "pc", interfaces: { FastEthernet0: "192.168.0.2/24" }, gateway: "192.168.0.1" },
      { name: "SRV1", model: "Server-PT", category: "server", interfaces: { FastEthernet0: "192.168.0.4/24" }, gateway: "192.168.0.1" },
      { name: "PC3", model: "PC-PT", category: "pc", interfaces: { FastEthernet0: "192.168.1.2/24" }, gateway: "192.168.1.1" },
    ],
    validations: [
      { check_type: "ping", from_device: "PC1", to_target: "SRV1", expected: "Reply" },
      { check_type: "ping", from_device: "PC1", to_target: "PC3", expected: "Reply" },
    ],
  });

  const pingToSrv1 = tool({
    name: "packet-tracer_pt_verify_connectivity",
    text: "PC1 → 192.168.0.4: CONNECTIVITY OK\nPackets: Sent = 4, Received = 4, Lost = 0 (0% loss),",
  });
  const pingToPc3 = tool({
    name: "packet-tracer_pt_verify_connectivity",
    text: "PC1 → 192.168.1.2: CONNECTIVITY OK\nPackets: Sent = 4, Received = 4, Lost = 0 (0% loss),",
  });

  it("keeps every executed ping and passes when all requested ones ran", () => {
    const { checks } = buildChecks([pingToSrv1, pingToPc3], planWithTwoPings);
    expect(checks.pings).toHaveLength(2);
    expect(checks.pings?.every((ping) => ping.ok)).toBe(true);
    expect(checks.connectivity?.ok).toBe(true);
    expect(checks.connectivity?.text).toContain("192.168.0.4");
    expect(checks.connectivity?.text).toContain("192.168.1.2");
  });

  it("fails connectivity when a requested ping never ran (PC1 -> SRV1)", () => {
    const { checks } = buildChecks([pingToPc3], planWithTwoPings);
    expect(checks.pings).toHaveLength(1);
    expect(checks.connectivity?.ok).toBe(false);
  });

  it("fails connectivity when the executed ping went to the wrong device", () => {
    const { checks } = buildChecks(
      [
        tool({
          name: "packet-tracer_pt_verify_connectivity",
          text: "PC1 → 192.168.1.2: CONNECTIVITY OK\nPackets: Sent = 4, Received = 4, Lost = 0 (0% loss),",
        }),
        tool({
          name: "packet-tracer_pt_verify_connectivity",
          text: "PC1 → 192.168.1.2: CONNECTIVITY OK\nPackets: Sent = 4, Received = 4, Lost = 0 (0% loss),",
        }),
      ],
      planWithTwoPings,
    );
    expect(checks.connectivity?.ok).toBe(false);
  });

  it("counts a PARTIAL ping with replies (3 of 4) as success — first-packet loss is normal", () => {
    const { checks } = buildChecks([
      tool({
        name: "packet-tracer_pt_verify_connectivity",
        text: "PC1 → 192.168.0.4: PARTIAL CONNECTIVITY (packet loss)\nPackets: Sent = 4, Received = 3, Lost = 1 (25% loss),",
      }),
    ]);
    expect(checks.pings?.[0].ok).toBe(true);
    expect(checks.connectivity?.ok).toBe(true);
  });

  it("fails a ping only when zero packets came back", () => {
    const { checks } = buildChecks([
      tool({
        name: "packet-tracer_pt_verify_connectivity",
        text: "PC1 → 192.168.0.4: CONNECTIVITY FAILED\nPackets: Sent = 4, Received = 0, Lost = 4 (100% loss),",
      }),
    ]);
    expect(checks.pings?.[0].ok).toBe(false);
    expect(checks.connectivity?.ok).toBe(false);
  });

  it("counts an IOS ping with some replies (80%) as success, 0% as failure", () => {
    const partial = buildChecks([
      tool({
        name: "packet-tracer_pt_verify_connectivity",
        text: "R1 → 192.168.0.4: Success rate is 80 percent (4/5), round-trip min/avg/max = 1/2/4 ms",
      }),
    ]);
    expect(partial.checks.pings?.[0].ok).toBe(true);
    const none = buildChecks([
      tool({
        name: "packet-tracer_pt_verify_connectivity",
        text: "R1 → 192.168.0.4: Success rate is 0 percent (0/5)",
      }),
    ]);
    expect(none.checks.pings?.[0].ok).toBe(false);
    expect(none.checks.connectivity?.ok).toBe(false);
  });

  it("counts a partial first try once the same requested ping passes on retry", () => {
    const { checks } = buildChecks(
      [
        tool({
          name: "packet-tracer_pt_verify_connectivity",
          text: "PC1 → 192.168.0.4: PARTIAL CONNECTIVITY (packet loss)\nPackets: Sent = 4, Received = 3, Lost = 1 (25% loss),",
        }),
        pingToSrv1,
      ],
      PlanSchema.parse({
        ...planWithTwoPings,
        validations: [{ check_type: "ping", from_device: "PC1", to_target: "SRV1", expected: "Reply" }],
      }),
    );
    expect(checks.pings).toHaveLength(2);
    expect(checks.connectivity?.ok).toBe(true);
  });

  it("keeps the legacy single-ping behaviour without a plan", () => {
    const { checks } = buildChecks([pingToPc3]);
    expect(checks.connectivity?.ok).toBe(true);
    expect(checks.pings).toHaveLength(1);
  });
});

describe("extractConfigurations", () => {
  const configPlan = PlanSchema.parse({
    ...plan,
    devices: [
      ...plan.devices,
      {
        name: "SW1",
        model: "2960-24TT",
        category: "switch",
        interfaces: {},
      },
    ],
  });

  it("groups generated config sections by known device names", () => {
    const configurations = extractConfigurations(
      [
        tool({
          name: "packet-tracer_pt_generate_configs",
          text: "R1:\nhostname R1\n!\nSW1:\nhostname SW1",
        }),
      ],
      configPlan,
    );
    expect(configurations.map(({ device, source, text }) => ({ device, source, text })))
      .toEqual([
        { device: "R1", source: "generated", text: "hostname R1\n!" },
        { device: "SW1", source: "generated", text: "hostname SW1" },
      ]);
  });

  it("records running configs only for explicit read-only config commands", () => {
    const configurations = extractConfigurations(
      [
        tool({
          name: "packet-tracer_pt_cli",
          input: { device: "R1", commands: ["show running-config"] },
          text: '{"output":"hostname R1\\ninterface GigabitEthernet0/0"}',
        }),
        tool({
          name: "packet-tracer_pt_cli",
          input: { device: "R1", commands: ["configure terminal"] },
          text: "Configuration changed",
        }),
        tool({
          name: "packet-tracer_pt_cli",
          input: { device: "R1", commands: ["show running-config"] },
          text: "% Invalid input detected at '^' marker.",
        }),
      ],
      configPlan,
    );
    expect(configurations).toHaveLength(1);
    expect(configurations[0]).toMatchObject({
      device: "R1",
      source: "running",
      text: "hostname R1\ninterface GigabitEthernet0/0",
    });
  });
});

describe("extractSavedProjectPath", () => {
  it("extracts a saved Packet Tracer project path from tool output", () => {
    expect(
      extractSavedProjectPath([
        tool({
          name: "packet-tracer_pt_save_project",
          text: JSON.stringify({
            path: "D:\\PacketPilot\\data\\artifacts\\labs\\lab_1234abcd\\lab_1234abcd.pkt",
          }),
        }),
      ]),
    ).toBe("D:\\PacketPilot\\data\\artifacts\\labs\\lab_1234abcd\\lab_1234abcd.pkt");
  });

  it("does not accept failed or non-pkt save results", () => {
    expect(
      extractSavedProjectPath([
        tool({
          name: "packet-tracer_pt_save_project",
          status: "error",
          text: "D:\\PacketPilot\\lab.pkt",
        }),
      ]),
    ).toBeNull();
    expect(
      extractSavedProjectPath([
        tool({
          name: "packet-tracer_pt_save_project",
          text: "D:\\PacketPilot\\lab.txt",
        }),
      ]),
    ).toBeNull();
  });
});

describe("isPlanValidated", () => {
  it("requires an explicit successful validation result", () => {
    expect(isPlanValidated({})).toBe(false);
    expect(isPlanValidated({ validation: { ok: false } })).toBe(false);
    expect(isPlanValidated({ validation: { ok: true } })).toBe(true);
  });
});

describe("isDeploymentVerified", () => {
  const checks = {
    bridge: { ok: true },
    validation: { ok: true },
    deploy: { ok: true },
    connectivity: { ok: true },
    health: { ok: true },
  };

  it("requires every live verification gate", () => {
    expect(isDeploymentVerified(checks)).toBe(true);
    expect(isDeploymentVerified({ ...checks, bridge: undefined })).toBe(false);
    expect(isDeploymentVerified({ ...checks, validation: { ok: false } })).toBe(false);
    expect(isDeploymentVerified({ ...checks, deploy: { ok: false } })).toBe(false);
    expect(isDeploymentVerified({ ...checks, connectivity: { ok: false } })).toBe(false);
    expect(isDeploymentVerified({ ...checks, health: { ok: false } })).toBe(false);
  });
});

describe("countNotes", () => {
  const pc = (name: string, address: string) => ({
    name,
    model: "PC-PT",
    category: "pc",
    role: "workstation",
    x: 0,
    y: 0,
    interfaces: { "FastEthernet0": address },
    gateway: "",
    interfaces_v6: {},
    gateway_v6: "",
    vlan: 0,
    wireless: false,
    ap: "",
  });

  it("compares requested PCs per LAN against each subnet, not the total", () => {
    const planWithTwoLans = PlanSchema.parse({
      ...plan,
      devices: [
        plan.devices[0],
        pc("PC1", "192.168.1.10/24"),
        pc("PC2", "192.168.1.11/24"),
        pc("PC3", "192.168.2.10/24"),
        pc("PC4", "192.168.2.11/24"),
      ],
    });
    expect(countNotes("1 router and 2 PCs per LAN", planWithTwoLans)).toEqual([]);
  });

  it("reports a mismatch when a LAN has the wrong number of PCs", () => {
    const planWithUnevenLans = PlanSchema.parse({
      ...plan,
      devices: [
        plan.devices[0],
        pc("PC1", "192.168.1.10/24"),
        pc("PC2", "192.168.1.11/24"),
        pc("PC3", "192.168.2.10/24"),
      ],
    });
    expect(countNotes("1 router and 2 PCs per LAN", planWithUnevenLans)).toContain(
      "Requested 2 PCs per LAN, plan has 2, 1 PCs per LAN.",
    );
  });
});

describe("collectTools", () => {
  it("reads the V2 message content shape", () => {
    const tools = collectTools([
      {
        id: "msg_1",
        type: "assistant",
        parts: [
          {
            type: "tool",
            id: "call_1",
            name: "packet-tracer_pt_bridge_status",
            state: {
              status: "completed",
              input: {},
              content: [{ type: "text", text: "CONNECTED" }],
            },
          },
        ],
      },
    ]);
    expect(tools).toHaveLength(1);
    expect(tools[0].text).toBe("CONNECTED");
  });
});

describe("lastAssistantText", () => {
  it("surfaces provider errors instead of losing them with the message body", () => {
    expect(
      lastAssistantText([
        {
          id: "msg_error",
          type: "assistant",
          parts: [],
          error: "Free usage limit reached.",
        },
      ]),
    ).toBe("OpenCode execution failed: Free usage limit reached.");
  });
});

describe("extractPlan", () => {
  it("prefers the plan passed to deploy over the planner default", () => {
    const tools = [
      tool({
        name: "packet-tracer_pt_plan_topology",
        text: JSON.stringify({
          ...plan,
          devices: [{ ...plan.devices[0], interfaces: { "GigabitEthernet0/0": "192.168.0.1/24" } }],
        }),
      }),
      tool({
        name: "packet-tracer_pt_live_deploy",
        input: { plan_json: JSON.stringify(plan) },
      }),
    ];
    const result = extractPlan(tools);
    expect(result?.devices[0].interfaces["GigabitEthernet0/0"]).toBe(
      "192.168.1.1/24",
    );
  });

  it("falls back to the planner output when no deploy input exists", () => {
    const tools = [
      tool({
        name: "packet-tracer_pt_plan_topology",
        text: `Plan:\n${JSON.stringify(plan)}`,
      }),
    ];
    expect(extractPlan(tools)?.devices).toHaveLength(1);
  });

  it("ignores plans from failed tools", () => {
    const tools = [
      tool({
        name: "packet-tracer_pt_live_deploy",
        status: "error",
        input: { plan_json: JSON.stringify(plan) },
      }),
    ];
    expect(extractPlan(tools)).toBeNull();
  });
});
