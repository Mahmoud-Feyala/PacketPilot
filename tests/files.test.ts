import { describe, expect, it } from "vitest";
import { LabSchema, type Lab } from "../src/lib/lab/schema";
import {
  compactConfiguration,
  configPackage,
  configurationText,
} from "../src/lib/workspace/files";

const base = LabSchema.parse({
  id: "lab_1234abcd",
  title: "Two LANs",
  prompt: "Two LANs through one router.",
  mode: "deploy",
  status: "deployed",
  createdAt: 1,
  updatedAt: 2,
  plan: null,
  checks: {},
  artifacts: [],
  configurations: [
    {
      device: "R1",
      source: "generated",
      status: "ok",
      at: 1,
      text: "hostname R1\ninterface GigabitEthernet0/0",
    },
    {
      device: "R1",
      source: "running",
      status: "ok",
      at: 2,
      text: "R1# show running-config\nBuilding configuration...\n\nhostname R1\ninterface GigabitEthernet0/0\nend",
    },
    {
      device: "SW1",
      source: "generated",
      status: "ok",
      at: 3,
      text: "hostname SW1\n",
    },
  ],
  notes: [],
});

describe("configurationText", () => {
  it("keeps a reference configuration as written", () => {
    expect(configurationText(base.configurations[0])).toBe(
      "hostname R1\ninterface GigabitEthernet0/0",
    );
  });

  it("strips the read-back preamble from a running configuration", () => {
    const text = configurationText(base.configurations[1]);
    expect(text.startsWith("hostname R1")).toBe(true);
    expect(text).not.toContain("show running-config");
  });
});

describe("configPackage", () => {
  it("prefers the read-back copy of a device over its reference", () => {
    const text = configPackage(base as Lab);
    expect(text.match(/^R1 \(read back\)$/gm)).toHaveLength(1);
    expect(text).not.toMatch(/^R1 \(reference\)$/m);
    expect(text).toMatch(/^SW1 \(reference\)$/m);
  });

  it("separates devices and names the file header", () => {
    const text = configPackage(base as Lab);
    expect(text).toContain("lab_1234abcd — device configurations");
    expect(text).toContain("Mode: Deploy");
    expect(text).toContain("=".repeat(64));
  });

  it("explains an empty capture instead of returning an empty file", () => {
    const empty = LabSchema.parse({ ...base, configurations: [] });
    expect(configPackage(empty as Lab)).toContain("no device configuration was captured");
  });
});

describe("compactConfiguration", () => {
  it("drops the IOS banner and version noise before the first real line", () => {
    const text = [
      "Building configuration...",
      "",
      "Current configuration : 1036 bytes",
      "!",
      "version 15.1",
      "no service timestamps log datetime msec",
      "no service password-encryption",
      "!",
      "hostname R1",
      "!",
      "end",
    ].join("\n");
    expect(compactConfiguration(text)).toBe("hostname R1\n!\nend");
  });

  it("leaves a generated configuration untouched", () => {
    expect(compactConfiguration("hostname SW1\nend")).toBe("hostname SW1\nend");
  });
});
