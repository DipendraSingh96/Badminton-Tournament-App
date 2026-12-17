import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { paletteFrom, parseColour } from "./palette";

describe("the hall's palette", () => {
  it("reads a colour however the stylesheet writes it", () => {
    expect(parseColour(" #071F15 ")).toEqual([7, 31, 21]);
    expect(parseColour("#fff")).toEqual([255, 255, 255]);
    expect(parseColour("rgb(7, 31, 21)")).toEqual([7, 31, 21]);
    expect(parseColour("rgba(239 232 209 / 22%)")).toEqual([239, 232, 209]);
    expect(() => parseColour("")).toThrow();
  });

  it("can be read from the app's dark theme, every colour of it", () => {
    const css = readFileSync(new URL("../../../app/globals.css", import.meta.url), "utf8");
    const dark = /\n\.dark \{([\s\S]*?)\n\}/.exec(css)![1]!;
    // What the dark theme doesn't set again is the base theme's.
    const base = readFileSync(new URL("../../../app/design-tokens.css", import.meta.url), "utf8");
    const palette = paletteFrom((variable) => {
      const value = new RegExp(`${variable}:\\s*([^;]+);`);
      return (value.exec(dark) ?? value.exec(base))?.[1] ?? "";
    });
    const ground = parseColour(palette.background);
    const floor = parseColour(palette.floor);
    const card = parseColour(palette.card);
    // The floor sits between the ground and a card.
    floor.forEach((part, i) => {
      expect(part).toBeGreaterThan(ground[i]!);
      expect(part).toBeLessThan(card[i]!);
    });
    for (const value of Object.values(palette).flat()) expect(value).toMatch(/^rgba?\(\d+, \d+, \d+(, [\d.]+)?\)$/);
  });
});
