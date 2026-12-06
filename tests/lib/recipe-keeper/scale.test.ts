import { describe, expect, it } from "vitest";
import { baseServings, formatAmount, parseAmount, scaleIngredient } from "@/lib/recipe-keeper/scale";

describe("parseAmount", () => {
  it.each([
    ["2", 2],
    ["1.5", 1.5],
    ["1/2", 0.5],
    ["1 1/2", 1.5],
    ["½", 0.5],
    ["1½", 1.5],
    ["2 ¾", 2.75],
    [".5", 0.5],
  ])("%s → %d", (token, value) => {
    expect(parseAmount(token)).toBeCloseTo(value);
  });

  it("rejects division by zero", () => {
    expect(parseAmount("1/0")).toBeNull();
  });
});

describe("formatAmount", () => {
  it.each([
    [3, "3"],
    [1.5, "1 ½"],
    [0.25, "¼"],
    [1 / 3, "⅓"],
    [2 / 3, "⅔"],
    [0.125, "⅛"],
    [2.2, "2.2"],
    [0.98, "1"],
    [2.01, "2"],
  ])("%d → %s", (value, text) => {
    expect(formatAmount(value)).toBe(text);
  });
});

describe("scaleIngredient", () => {
  it.each([
    ["1 ½ cups flour", 2, "3 cups flour"],
    ["2-3 cloves garlic", 2, "4-6 cloves garlic"],
    ["2 to 3 cloves garlic", 2, "4 to 6 cloves garlic"],
    ["1/2 tsp salt", 3, "1 ½ tsp salt"],
    ["¾ cup milk", 2, "1 ½ cup milk"],
    ["1 (28 ounce) can tomatoes", 2, "2 (28 ounce) can tomatoes"],
    ["4 eggs", 0.5, "2 eggs"],
    ["1cup water", 0.5, "½ cup water"],
    ["3 tbsp butter", 1 / 3, "1 tbsp butter"],
  ])("%s × %d → %s", (line, factor, expected) => {
    expect(scaleIngredient(line, factor)).toBe(expected);
  });

  it.each(["Salt to taste", "a pinch of nutmeg", "For the sauce", ""])("leaves %j alone", (line) => {
    expect(scaleIngredient(line, 2)).toBe(line);
  });

  it("returns the line unchanged at 1×", () => {
    expect(scaleIngredient("1 1/2 cups flour", 1)).toBe("1 1/2 cups flour");
  });
});

describe("baseServings", () => {
  it("reads the first whole number", () => {
    expect(baseServings("4 servings")).toBe(4);
    expect(baseServings("Serves 4-6")).toBe(4);
    expect(baseServings("one loaf")).toBeNull();
    expect(baseServings(null)).toBeNull();
    expect(baseServings("0 servings")).toBeNull();
  });
});
