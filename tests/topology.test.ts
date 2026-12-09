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

  it("smart layout layers infrastructure above hosts and uncrosses links", () => {
    const plan = PlanSchema.parse({
      devices: [
        { name: "R1", model: "2911", category: "router" },
        { name: "SW1", model: "2960", category: "switch" },
        { name: "SW2", model: "2960", category: "switch" },
        { name: "PC1", model: "PC-PT", category: "pc" },
        { name: "PC2", model: "PC-PT", category: "pc" },
      ],
      links: [
        { device_a: "SW1", port_a: "FastEthernet0/1", device_b: "PC2", port_b: "FastEthernet0" },
        { device_a: "SW2", port_a: "FastEthernet0/1", device_b: "PC1", port_b: "FastEthernet0" },
      ],
    });

    const graph = buildGraph(plan, { layout: "smart" });
    const byId = new Map(graph.nodes.map((node) => [node.id, node.position]));
    // PC2 hangs off the left switch, PC1 off the right one: the host row is
    // reordered so each link drops roughly straight down instead of crossing.
    expect(byId.get("PC2")!.x).toBeLessThan(byId.get("PC1")!.x);
    expect(byId.get("R1")!.y).toBeLessThan(byId.get("SW1")!.y);
    expect(byId.get("SW1")!.y).toBeLessThan(byId.get("PC1")!.y);
    expect(graph.nodes.find((node) => node.id === "SW1")?.data.degree).toBe(1);
    expect(graph.edges[0].data).toMatchObject({ kind: "access", cableKey: "straight" });
  });

  it("tags trunk and uplink edges and separates vertically colliding cards", () => {
    const plan = PlanSchema.parse({
      devices: [
        { name: "R1", model: "2911", category: "router", x: 200, y: 100 },
        { name: "SW1", model: "2960", category: "switch", x: 200, y: 150 },
        { name: "SW2", model: "2960", category: "switch", x: 520, y: 150 },
      ],
      links: [
        { device_a: "R1", port_a: "GigabitEthernet0/0", device_b: "SW1", port_b: "GigabitEthernet0/1", cable: "straight" },
        { device_a: "SW1", port_a: "GigabitEthernet0/2", device_b: "SW2", port_b: "GigabitEthernet0/1", cable: "cross" },
      ],
      trunks: [{ switch: "SW1", port: "GigabitEthernet0/2" }],
    });

    const graph = buildGraph(plan);
    expect(graph.edges[0].data).toMatchObject({ kind: "uplink", cableKey: "straight" });
    expect(graph.edges[1].data).toMatchObject({ kind: "trunk", cableKey: "trunk", trunk: true });
    const byId = new Map(graph.nodes.map((node) => [node.id, node.position]));
    expect(Math.abs(byId.get("SW1")!.y - byId.get("R1")!.y)).toBeGreaterThanOrEqual(110);
  });
});

describe("LAN zones", () => {
  const twoLanPlan = () =>
    PlanSchema.parse({
      devices: [
        { name: "R1", model: "2911", category: "router", x: 450, y: 45, interfaces: { "GigabitEthernet0/0": "192.168.0.1/24", "GigabitEthernet0/1": "192.168.1.1/24" } },
        { name: "SW1", model: "2960-24TT", category: "switch", x: 393, y: 184 },
        { name: "PC1", model: "PC-PT", category: "pc", x: 250, y: 334, interfaces: { FastEthernet0: "192.168.0.2/24" }, gateway: "192.168.0.1" },
        { name: "PC2", model: "PC-PT", category: "pc", x: 340, y: 334, interfaces: { FastEthernet0: "192.168.0.3/24" }, gateway: "192.168.0.1" },
        { name: "SRV1", model: "Server-PT", category: "server", x: 430, y: 334, interfaces: { FastEthernet0: "192.168.0.4/24" }, gateway: "192.168.0.1" },
        { name: "SW2", model: "2960-24TT", category: "switch", x: 621, y: 184 },
        { name: "PC3", model: "PC-PT", category: "pc", x: 560, y: 334, interfaces: { FastEthernet0: "192.168.1.2/24" }, gateway: "192.168.1.1" },
        { name: "PC4", model: "PC-PT", category: "pc", x: 670, y: 334, interfaces: { FastEthernet0: "192.168.1.3/24" }, gateway: "192.168.1.1" },
      ],
      links: [
        { device_a: "R1", port_a: "GigabitEthernet0/0", device_b: "SW1", port_b: "GigabitEthernet0/1" },
        { device_a: "R1", port_a: "GigabitEthernet0/1", device_b: "SW2", port_b: "GigabitEthernet0/1" },
        { device_a: "SW1", port_a: "FastEthernet0/1", device_b: "PC1", port_b: "FastEthernet0" },
        { device_a: "SW1", port_a: "FastEthernet0/2", device_b: "PC2", port_b: "FastEthernet0" },
        { device_a: "SW1", port_a: "FastEthernet0/3", device_b: "SRV1", port_b: "FastEthernet0" },
        { device_a: "SW2", port_a: "FastEthernet0/1", device_b: "PC3", port_b: "FastEthernet0" },
        { device_a: "SW2", port_a: "FastEthernet0/2", device_b: "PC4", port_b: "FastEthernet0" },
      ],
    });

  it("draws one zone per LAN around its switch and hosts, router outside", () => {
    const graph = buildGraph(twoLanPlan());
    expect(graph.nodes).toHaveLength(8);
    expect(graph.zones).toHaveLength(2);
    const [admin, it] = graph.zones;
    expect(admin.subnet).toBe("192.168.0.0/24");
    expect(admin.deviceNames).toEqual(["PC1", "PC2", "SRV1", "SW1"]);
    expect(it.subnet).toBe("192.168.1.0/24");
    expect(it.deviceNames).toEqual(["PC3", "PC4", "SW2"]);
    for (const zone of graph.zones) {
      expect(zone.deviceNames).not.toContain("R1");
      expect(zone.width).toBeGreaterThan(184);
      expect(zone.height).toBeGreaterThan(104);
      expect([0, 1]).toContain(zone.index);
    }
    expect(admin.index).not.toBe(it.index);
  });

  it("keeps LAN zone rectangles disjoint so the outlines never cross cards", () => {
    const graph = buildGraph(twoLanPlan());
    const rects = graph.zones.map((zone) => ({
      left: zone.x - zone.width / 2,
      right: zone.x + zone.width / 2,
      top: zone.y - zone.height / 2,
      bottom: zone.y + zone.height / 2,
      zone,
    }));
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i];
        const b = rects[j];
        const disjoint =
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        expect(disjoint).toBe(true);
      }
    }
    // Every member card stays fully inside its own zone rectangle.
    const byId = new Map(graph.nodes.map((node) => [node.id, node.position]));
    for (const rect of rects) {
      for (const name of rect.zone.deviceNames) {
        const position = byId.get(name)!;
        expect(position.x - 184 / 2).toBeGreaterThanOrEqual(rect.left);
        expect(position.x + 184 / 2).toBeLessThanOrEqual(rect.right);
        expect(position.y - 104 / 2).toBeGreaterThanOrEqual(rect.top);
        expect(position.y + 104 / 2).toBeLessThanOrEqual(rect.bottom);
      }
    }
  });

  it("returns no zones for a flat single-LAN plan", () => {
    const plan = PlanSchema.parse({
      devices: [
        { name: "SW1", model: "2960", category: "switch", x: 100, y: 100 },
        { name: "PC1", model: "PC-PT", category: "pc", x: 100, y: 300, interfaces: { FastEthernet0: "192.168.1.2/24" } },
        { name: "PC2", model: "PC-PT", category: "pc", x: 300, y: 300, interfaces: { FastEthernet0: "192.168.1.3/24" } },
      ],
      links: [
        { device_a: "SW1", port_a: "FastEthernet0/1", device_b: "PC1", port_b: "FastEthernet0" },
        { device_a: "SW1", port_a: "FastEthernet0/2", device_b: "PC2", port_b: "FastEthernet0" },
      ],
    });
    expect(buildGraph(plan).zones).toEqual([]);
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
