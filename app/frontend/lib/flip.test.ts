import { describe, expect, it } from "vitest";

import { planFlip } from "./flip";

// Positions are the rows' top offsets inside the table, in pixels, keyed by fund id.
describe("planFlip", () => {
  it("moves a row by the distance between its old and new place", () => {
    const before = new Map([["a", 0], ["b", 40], ["c", 80]]);
    const after = new Map([["c", 0], ["a", 40], ["b", 80]]);
    expect(planFlip(before, after)).toEqual({ moved: [["c", 80], ["a", -40], ["b", -40]], entered: [] });
  });

  it("fades in rows that were not shown before and ignores rows that left", () => {
    const before = new Map([["a", 0], ["gone", 40]]);
    const after = new Map([["a", 0], ["new", 40]]);
    expect(planFlip(before, after)).toEqual({ moved: [], entered: ["new"] });
  });

  it("does nothing on the first display (no previous positions)", () => {
    expect(planFlip(new Map(), new Map([["a", 0]]))).toEqual({ moved: [], entered: [] });
  });

  it("ignores sub-pixel differences", () => {
    expect(planFlip(new Map([["a", 10]]), new Map([["a", 10.4]]))).toEqual({ moved: [], entered: [] });
  });
});
