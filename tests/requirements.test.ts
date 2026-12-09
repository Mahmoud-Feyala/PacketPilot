import { describe, expect, it } from "vitest";
import {
  assessLab,
  canonicalProject,
  filterConfiguration,
  parseNumberedRequirements,
  parseRequestedDevices,
  pingMatrix,
} from "../src/lib/lab/requirements";
import { buildReport } from "../src/lib/lab/report";
import type { Lab } from "../src/lib/lab/schema";

const prompt = `**Prompt: Small Office Network Design**

Design a small office network using Cisco Packet Tracer.

The network should contain:
- 1 Router
- 2 Switches
- 1 Server
- 4 Desktop Computers
- 1 Network Printer
- 2 Laptops connected through Wi-Fi
- 1 Wireless Access Point

**Network Structure:**
- Administration Department: 2 PCs
- IT Department: 2 PCs
- Shared Resources: 1 Server and 1 Network Printer
- Wireless Network: 2 Laptops

**Requirements:**
1. Connect all network devices properly.
2. Assign unique IP addresses to each device.
3. Configure the server to provide basic network services.
4. Configure wireless connectivity for laptops.
5. Enable communication between departments.
6. Test the network using ping commands.`;

function device(
  name: string,
  model: string,
  category: string,
  interfaces: Record<string, string> = {},
  extra: Record<string, unknown> = {},
) {
  return {
    name,
    model,
    category,
    role: "end_host",
    x: 0,
    y: 0,
    interfaces,
    gateway: "",
    interfaces_v6: {},
    gateway_v6: "",
    vlan: 0,
    wireless: false,
    ap: "",
    ...extra,
  };
}

function realLab(): Lab {
  return {
    id: "lab_a549afc0",
    title: "**Prompt: Small Office Network Design**",
    prompt,
    mode: "deploy",
    status: "deployed",
    demo: false,
    createdAt: 1796732662984,
    updatedAt: 1796746327220,
    plan: {
      name: "small_office",
      devices: [
        device("R1", "2911", "router", {
          "GigabitEthernet0/0": "192.168.0.1/24",
          "GigabitEthernet0/1": "192.168.1.1/24",
        }),
        device("SW1", "2960-24TT", "switch"),
        device("PC1", "PC-PT", "pc", { FastEthernet0: "192.168.0.2/24" }),
        device("PC2", "PC-PT", "pc", { FastEthernet0: "192.168.0.3/24" }),
        device("PC3", "PC-PT", "pc", { FastEthernet0: "192.168.0.4/24" }),
        device("PC4", "PC-PT", "pc", { FastEthernet0: "192.168.0.5/24" }),
        device("LT1", "Laptop-PT", "laptop", { FastEthernet0: "192.168.0.6/24" }),
        device("LT2", "Laptop-PT", "laptop", { FastEthernet0: "192.168.0.7/24" }),
        device("SW2", "2960-24TT", "switch"),
        device("AP1", "AccessPoint-PT", "accesspoint"),
        device("SRV1", "Server-PT", "server", { FastEthernet0: "192.168.0.8/24" }),
      ],
      links: Array.from({ length: 10 }, (_, index) => ({
        device_a: index === 0 ? "R1" : "SW1",
        port_a: `GigabitEthernet0/${index}`,
        device_b: index === 0 ? "SW1" : "PC1",
        port_b: `FastEthernet0/${index}`,
        cable: "straight",
      })),
      modules: [],
      vlans: [],
      trunks: [],
      access_ports: [],
      subinterfaces: [],
      validations: [{ check_type: "ping", from_device: "PC1", to_target: "PC4", expected: "Reply" }],
    },
    checks: {
      bridge: { ok: true, text: "CONNECTED", at: 1 },
      validation: { ok: true, text: '{"valid":true,"error_count":0}', at: 1 },
      deploy: {
        ok: true,
        text:
          "Devices: 11/11 verified\nLinks: 10/10 verified\n" +
          "DHCP leases (live, use these to ping): PC1 192.168.0.7 (table said 192.168.0.2), PC2 192.168.0.4 (table said 192.168.0.3)",
        at: 1,
      },
      connectivity: {
        ok: true,
        text: "PC1 → 192.168.0.4: CONNECTIVITY OK\nPackets: Sent = 4, Received = 4, Lost = 0 (0% loss),",
        at: 1,
      },
      health: { ok: true, text: '{"healthy":true}', at: 1 },
    },
    artifacts: [
      {
        name: "lab_a549afc0-topology.png",
        file: "lab_a549afc0-topology.png",
        bytes: 19457,
        at: 1,
        purpose: "topology",
      },
      { name: "lab_a549afc0.pkt", file: "lab_a549afc0.pkt", bytes: 69035, at: 1 },
      { name: "Lab report (Markdown)", file: "report.md", bytes: 10097, at: 1, purpose: "other" },
    ],
    configurations: [
      { device: "R1", source: "running", status: "completed", text: "R1 (CLI) — 2 command(s): 2 ok\n\n> enable    [ok]\n\nR1#show running-config    [ok]\nBuilding configuration...\n\nCurrent configuration : 1036 bytes\n!\nhostname R1", at: 1 },
      { device: "R1", source: "generated", status: "completed", text: "hostname R1\ninterface GigabitEthernet0/0", at: 1 },
    ],
    notes: ["Export: lab_a549afc0.pkt"],
    summary: "**Lab lab_a549afc0 — deployed and verified.** The printer is not in the lab. The laptops are wired, not Wi-Fi.",
    cancelRequested: false,
  };
}

describe("parseRequestedDevices", () => {
  it("reads the real request's device counts and the wireless hint", () => {
    const requested = parseRequestedDevices(prompt);
    const byKind = new Map(requested.map((item) => [item.kind, item]));
    expect(byKind.get("router")?.count).toBe(1);
    expect(byKind.get("switch")?.count).toBe(2);
    expect(byKind.get("server")?.count).toBe(1);
    expect(byKind.get("pc")?.count).toBe(4);
    expect(byKind.get("printer")?.count).toBe(1);
    expect(byKind.get("laptop")?.count).toBe(2);
    expect(byKind.get("laptop")?.wireless).toBe(true);
    expect(byKind.get("accesspoint")?.count).toBe(1);
  });

  it("returns nothing for a prompt with no counts", () => {
    expect(parseRequestedDevices("Build me a campus.")).toEqual([]);
  });
});

describe("parseNumberedRequirements", () => {
  it("reads the six numbered requirements in order", () => {
    const requirements = parseNumberedRequirements(prompt);
    expect(requirements).toHaveLength(6);
    expect(requirements[0]).toMatch(/Connect all network devices/);
    expect(requirements[5]).toMatch(/ping/);
  });
});

describe("filterConfiguration", () => {
  it("drops the CLI transcript and keeps the printed configuration", () => {
    const filtered = filterConfiguration(
      "R1 (CLI) — 2 command(s): 2 ok\n\n> enable    [ok]\n\nR1#show running-config    [ok]\nBuilding configuration...\n\nCurrent configuration : 1036 bytes\n!\nhostname R1",
    );
    expect(filtered.startsWith("Building configuration...")).toBe(true);
    expect(filtered).not.toContain("enable");
    expect(filtered).toContain("hostname R1");
  });

  it("leaves a generated configuration untouched", () => {
    expect(filterConfiguration("hostname R1\n!")).toBe("hostname R1\n!");
  });
});

describe("assessLab on the recorded small-office lab", () => {
  const lab = realLab();

  it("derives the title from the prompt and calls the result partially met", () => {
    const assessment = assessLab(lab);
    expect(assessment.title).toBe("Small Office Network Design");
    expect(assessment.health).toBe("partial");
    expect(assessment.healthLabel).toBe("Partially met");
    expect(assessment.solution).toContain("Partially met");
    expect(assessment.solution).not.toContain("deployed and verified");
  });

  it("marks the missing printer, wired laptops and flat network as unmet", () => {
    const assessment = assessLab(lab);
    const byId = new Map(assessment.coverage.map((entry) => [entry.id, entry]));
    expect(byId.get("inventory-printer")?.state).toBe("not_met");
    expect(byId.get("inventory-printer")?.evidence).toMatch(/pt_add_device/);
    expect(byId.get("wireless-laptops")?.state).toBe("not_met");
    expect(byId.get("departments")?.state).toBe("not_met");
    expect(byId.get("inventory-router")?.state).toBe("met");
  });

  it("credits every requested ping when all of them were executed", () => {
    const lab = realLab();
    lab.plan!.validations = [
      { check_type: "ping", from_device: "PC1", to_target: "SRV1", expected: "Reply" },
      { check_type: "ping", from_device: "PC1", to_target: "PC3", expected: "Reply" },
    ];
    lab.checks.pings = [
      { ok: true, text: "PC1 → 192.168.0.8: CONNECTIVITY OK\nPackets: Sent = 4, Received = 4, Lost = 0 (0% loss),", at: 1 },
      { ok: true, text: "PC1 → 192.168.0.4: CONNECTIVITY OK\nPackets: Sent = 4, Received = 4, Lost = 0 (0% loss),", at: 1 },
    ];
    lab.checks.connectivity = {
      ok: true,
      text: lab.checks.pings.map((ping) => ping.text).join("\n"),
      at: 1,
    };
    const pings = pingMatrix(lab);
    expect(pings).toEqual([
      { from: "PC1", target: "SRV1 (192.168.0.8)", expected: "Reply", result: "Passed", detail: "4 of 4 replies, 0% loss" },
      { from: "PC1", target: "PC3 (192.168.0.4)", expected: "Reply", result: "Passed", detail: "4 of 4 replies, 0% loss" },
    ]);
    const markdown = buildReport(lab);
    expect(markdown).not.toContain("Not run");
    expect(markdown).toContain("| PC1 | SRV1 (192.168.0.8) | Reply | Passed |");
  });

  it("credits a requested ping whose only recorded try got 3 of 4 replies", () => {
    const lab = realLab();
    lab.plan!.validations = [
      { check_type: "ping", from_device: "PC1", to_target: "SRV1", expected: "Reply" },
    ];
    // Saved under the old strict rule: ok:false on a ping that did get replies.
    lab.checks.pings = [
      { ok: false, text: "PC1 → 192.168.0.8: PARTIAL CONNECTIVITY (packet loss)\nPackets: Sent = 4, Received = 3, Lost = 1 (25% loss),", at: 1 },
    ];
    lab.checks.connectivity = { ok: false, text: lab.checks.pings[0].text, at: 1 };
    const requested = pingMatrix(lab).find((row) => row.target.startsWith("SRV1"));
    expect(requested?.result).toBe("Passed");
    expect(requested?.detail).toBe("3 of 4 replies, 25% loss");
    const assessment = assessLab(lab);
    expect(assessment.coverage.find((entry) => entry.id === "requirement-6")?.state).toBe("met");
    expect(assessment.health).toBe("partial");
    const markdown = buildReport(lab);
    expect(markdown).toContain("Result: **Passed**.");
    expect(markdown).toContain("| PC1 | SRV1 (192.168.0.8) | Reply | Passed | 3 of 4 replies, 25% loss |");
  });

  it("keeps a requested ping Passed when a 3-of-4 first try is retried to 4 of 4", () => {
    const lab = realLab();
    lab.plan!.validations = [
      { check_type: "ping", from_device: "PC1", to_target: "SRV1", expected: "Reply" },
    ];
    lab.checks.pings = [
      { ok: false, text: "PC1 → 192.168.0.8: PARTIAL CONNECTIVITY (packet loss)\nPackets: Sent = 4, Received = 3, Lost = 1 (25% loss),", at: 1 },
      { ok: true, text: "PC1 → 192.168.0.8: CONNECTIVITY OK\nPackets: Sent = 4, Received = 4, Lost = 0 (0% loss),", at: 2 },
    ];
    lab.checks.connectivity = {
      ok: true,
      text: lab.checks.pings.map((ping) => ping.text).join("\n"),
      at: 2,
    };
    const requested = pingMatrix(lab).find((row) => row.target.startsWith("SRV1"));
    expect(requested?.result).toBe("Passed");
  });

  it("keeps the requested ping Not run and shows the executed one separately", () => {
    const pings = pingMatrix(lab);
    const requested = pings.find((row) => row.target === "PC4");
    const executed = pings.find((row) => row.target === "192.168.0.4");
    expect(requested?.result).toBe("Not run");
    expect(executed?.result).toBe("Passed");
    expect(executed?.detail).toBe("4 of 4 replies, 0% loss");
  });

  it("lists deviations without repeating the agent summary", () => {
    const assessment = assessLab(lab);
    const titles = assessment.deviations.map((deviation) => deviation.title);
    expect(titles.some((title) => /printer/i.test(title))).toBe(true);
    expect(titles.some((title) => /wireless/i.test(title))).toBe(true);
    expect(titles.some((title) => /departments/i.test(title))).toBe(true);
    expect(titles.some((title) => /DHCP leases/i.test(title))).toBe(true);
    expect(titles.some((title) => /not run/i.test(title))).toBe(true);
  });

  it("keeps one canonical project path and consistent counts", () => {
    const assessment = assessLab(lab);
    expect(assessment.stats.devices).toBe(11);
    expect(assessment.stats.links).toBe(10);
    expect(assessment.stats.endpoints).toBe(12);
    expect(canonicalProject(lab)?.path).toBe("data/labs/lab_a549afc0/artifacts/lab_a549afc0.pkt");
  });
});

describe("buildReport on the recorded small-office lab", () => {
  const markdown = buildReport(realLab());

  it("uses the clean title and an honest result line", () => {
    expect(markdown.startsWith("# Small Office Network Design")).toBe(true);
    expect(markdown).toContain("- Result: **Partially met**");
    expect(markdown).not.toContain("deployed and verified");
  });

  it("includes coverage, deviations and a ping matrix with Not run", () => {
    expect(markdown).toContain("## Requirement coverage");
    expect(markdown).toContain("## Deviations from the request");
    expect(markdown).toContain("| PC1 | PC4 | Reply | Not run |");
    expect(markdown).toContain("| PC1 | 192.168.0.4 | Reply | Passed | 4 of 4 replies, 0% loss |");
  });

  it("shows exactly one project path and no absolute machine path", () => {
    const matches = markdown.match(/data\/[\w./-]+\.pkt/g) ?? [];
    expect(new Set(matches)).toEqual(new Set(["data/labs/lab_a549afc0/artifacts/lab_a549afc0.pkt"]));
    expect(markdown).not.toMatch(/[A-Z]:\\/);
    expect(markdown).toContain("67.4 KB");
  });

  it("filters the CLI transcript and banner out of the device configuration", () => {
    // The report shows what the device printed, not the console preamble.
    expect(markdown).not.toContain("Building configuration...");
    expect(markdown).not.toContain("> enable    [ok]");
    expect(markdown).not.toContain("2 command(s)");
  });

  it("does not repeat the agent's pasted summary", () => {
    expect(markdown).not.toContain("The printer is not in the lab.");
    expect(markdown).not.toContain("The laptops are wired");
  });
});
