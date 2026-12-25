import { describe, expect, it } from "vitest";
import { parseQuery } from "@/components/layout/search-query";

describe("parseQuery", () => {
  it.each([
    ["", { kind: "empty" }],
    ["   ", { kind: "empty" }],
    ["?", { kind: "help" }],
    [" ? ", { kind: "help" }],
    ["?foo", { kind: "title", text: "?foo" }],
    ["team", { kind: "title", text: "team" }],
    ["  team ", { kind: "title", text: "team" }],
    ["#", { kind: "all", text: "" }],
    ["#plan", { kind: "all", text: "plan" }],
    [" # plan ", { kind: "all", text: "plan" }],
  ])("reads %j as %j", (raw, expected) => {
    expect(parseQuery(raw)).toEqual(expected);
  });
});
