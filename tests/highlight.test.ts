import { describe, expect, it } from "vitest";
import { countConfigLines, highlightIos, highlightIosLine } from "../src/lib/workspace/highlight";

function kinds(line: string) {
  return highlightIosLine(line).map((token) => [token.text, token.kind] as const);
}

function joined(line: string) {
  return highlightIosLine(line)
    .map((token) => token.text)
    .join("");
}

describe("highlightIosLine", () => {
  it("round-trips a line exactly, including indentation", () => {
    const line = " ip address 192.168.10.1 255.255.255.0";
    expect(joined(line)).toBe(line);
  });

  it("marks keywords, interface names and addresses", () => {
    expect(kinds("interface GigabitEthernet0/0")).toEqual([
      ["interface", "keyword"],
      [" ", "plain"],
      ["GigabitEthernet0/0", "interface"],
    ]);
    expect(kinds(" ip address 192.168.20.1 255.255.255.0")).toEqual([
      [" ", "plain"],
      ["ip", "keyword"],
      [" ", "plain"],
      ["address", "keyword"],
      [" ", "plain"],
      ["192.168.20.1", "address"],
      [" ", "plain"],
      ["255.255.255.0", "address"],
    ]);
  });

  it("treats a comment line as one comment token", () => {
    expect(kinds("# IP Address : 192.168.10.13")).toEqual([
      ["# IP Address : 192.168.10.13", "comment"],
    ]);
  });

  it("keeps the IOS separator line apart", () => {
    expect(kinds("!")).toEqual([["!", "separator"]]);
    expect(kinds("!")).not.toEqual(kinds("# note"));
  });

  it("does not colour a word that merely starts like a keyword", () => {
    expect(kinds(" hostname R1")).toEqual([
      [" ", "plain"],
      ["hostname", "keyword"],
      [" ", "plain"],
      ["R1", "plain"],
    ]);
  });

  it("handles an empty line and a blank string", () => {
    expect(highlightIosLine("")).toEqual([{ text: "", kind: "plain" }]);
    expect(highlightIosLine("   ")).toEqual([{ text: "   ", kind: "plain" }]);
  });
});

describe("highlightIos", () => {
  it("splits a configuration into coloured lines", () => {
    const lines = highlightIos("hostname R1\r\n!\r\nend");
    expect(lines).toHaveLength(3);
    expect(lines[1][0].kind).toBe("separator");
  });
});

describe("countConfigLines", () => {
  it("counts real lines and ignores the trailing newline", () => {
    expect(countConfigLines("hostname R1\n!\nend\n")).toBe(3);
    expect(countConfigLines("hostname R1")).toBe(1);
    expect(countConfigLines("")).toBe(1);
  });
});
