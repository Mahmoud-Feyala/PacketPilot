import { describe, expect, it } from "vitest";
import { PlanSchema } from "../src/lib/plan/schema";
import { buildGraph } from "../src/lib/topology/graph";
import { cableTypes, devicePeers } from "../src/lib/topology/inspect";

describe("buildGraph", () => {
  it("uses the nearest-facing handles and ignores links with missing nodes", () => {
    const plan = PlanSchema.parse({
      devices: [
        { name: "R1", model: "2911", category: "router", x: 100, y: 100 },
        { name: "SW1", model: "2960", category: "switch", x: 300, y: 100 },
        { name: "PC1", model: "PC-PT", category: "pc", x: 300, y: 300 },
      ],
      links: [
        {
          device_a: "R1",
          port_a: "GigabitEthernet0/0",
          device_b: "SW1",
          port_b: "GigabitEthernet0/1",
        },
        {
          device_a: "SW1",
          port_a: "FastEthernet0/1",
          device_b: "PC1",
          port_b: "FastEthernet0",
        },
        {
          device_a: "SW1",
          port_a: "FastEthernet0/2",
          device_b: "missing",
          port_b: "FastEthernet0",
        },
      ],
    });

    const graph = buildGraph(plan);
    expect(graph.nodes).toHaveLength(3);
    expect(graph.edges).toHaveLength(2);
    expect(graph.edges[0]).toMatchObject({
      sourceHandle: "source-right",
      targetHandle: "target-left",
    });
    expect(graph.edges[1]).toMatchObject({
      sourceHandle: "source-bottom",
      targetHandle: "target-top",
    });
  });

  it("spreads same-row devices so fixed-width cards do not overlap", () => {
    const plan = PlanSchema.parse({
      devices: [
        { name: "R1", model: "2911", category: "router", x: 450, y: 45 },
        { name: "PC1", model: "PC-PT", category: "pc", x: 336, y: 334 },
        { name: "PC2", model: "PC-PT", category: "pc", x: 450, y: 334 },
        { name: "PC3", model: "PC-PT", category: "pc", x: 564, y: 334 },
      ],
      links: [],
    });

    const graph = buildGraph(plan);
    const xs = graph.nodes
      .filter((node) => node.id.startsWith("PC"))
      .map((node) => node.position.x)
      .sort((a, b) => a - b);
    expect(xs[1] - xs[0]).toBeGreaterThanOrEqual(200);
    expect(xs[2] - xs[1]).toBeGreaterThanOrEqual(200);
    expect((xs[0] + xs[2]) / 2).toBe(450);
  });

  it("creates distinct fallback positions when coordinates are missing", () => {
    const plan = PlanSchema.parse({
      devices: [
        { name: "R1", model: "2911", category: "router" },
        { name: "SW1", model: "2960", category: "switch" },
        { name: "PC1", model: "PC-PT", category: "pc" },
      ],
      links: [],
    });

    const graph = buildGraph(plan);
    const positions = graph.nodes.map((node) => node.position);
    expect(new Set(positions.map(({ x, y }) => `${x}:${y}`)).size).toBe(3);
    expect(positions[0].y).toBeLessThan(positions[1].y);
    expect(positions[1].y).toBeLessThan(positions[2].y);
  });
});

describe("plan inspection", () => {
  const plan = PlanSchema.parse({
    devices: [
      { name: "R1", model: "2911", category: "router", x: 100, y: 100 },
      { name: "SW1", model: "2960", category: "switch", x: 300, y: 100 },
      { name: "SW2", model: "2960", category: "switch", x: 500, y: 100 },
      { name: "PC1", model: "PC-PT", category: "pc", x: 300, y: 300 },
    ],
    links: [
      {
        device_a: "R1",
        port_a: "GigabitEthernet0/0",
        device_b: "SW1",
        port_b: "GigabitEthernet0/1",
        cable: "straight",
      },
      {
        device_a: "SW1",
        port_a: "GigabitEthernet0/2",
        device_b: "SW2",
        port_b: "GigabitEthernet0/1",
        cable: "cross",
      },
      {
        device_a: "SW1",
        port_a: "FastEthernet0/1",
        device_b: "PC1",
        port_b: "FastEthernet0",
        cable: "straight",
      },
    ],
    trunks: [{ switch: "SW1", port: "GigabitEthernet0/2" }],
  });

  it("lists the cable types actually used and marks trunk ports", () => {
    expect(cableTypes(plan)).toEqual(["straight", "trunk"]);
  });

  it("reads peers from the saved links only", () => {
    expect(devicePeers(plan, "SW1")).toEqual([
      { name: "R1", port: "GigabitEthernet0/1", peerPort: "GigabitEthernet0/0", cable: "straight", trunk: false },
      { name: "SW2", port: "GigabitEthernet0/2", peerPort: "GigabitEthernet0/1", cable: "cross", trunk: true },
      { name: "PC1", port: "FastEthernet0/1", peerPort: "FastEthernet0", cable: "straight", trunk: false },
    ]);
    expect(devicePeers(plan, "PC1")).toHaveLength(1);
    expect(devicePeers(plan, "missing")).toEqual([]);
  });
});
