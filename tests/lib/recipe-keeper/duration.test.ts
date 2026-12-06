import { describe, expect, it } from "vitest";
import { formatMinutes, parseIsoDuration } from "@/lib/recipe-keeper/duration";

describe("parseIsoDuration", () => {
  it.each([
    ["PT1H15M", 75],
    ["PT45M", 45],
    ["PT2H", 120],
    ["P1DT2H", 1560],
    ["PT90S", 2],
    ["PT0.5H", 30],
    ["pt20m", 20],
  ])("%s → %i minutes", (input, minutes) => {
    expect(parseIsoDuration(input)).toBe(minutes);
  });

  it.each(["PT0M", "P", "PT", "1 hour", "", "PTXM"])("rejects %j", (input) => {
    expect(parseIsoDuration(input)).toBeNull();
  });

  it("rejects non-strings", () => {
    expect(parseIsoDuration(30)).toBeNull();
    expect(parseIsoDuration(undefined)).toBeNull();
  });
});

describe("formatMinutes", () => {
  it.each([
    [45, "45 min"],
    [60, "1 hr"],
    [75, "1 hr 15 min"],
    [1500, "25 hr"],
  ])("%i → %s", (minutes, text) => {
    expect(formatMinutes(minutes)).toBe(text);
  });
});
