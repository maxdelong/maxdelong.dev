import { describe, expect, it } from "vitest";
import { ingredientKeys, ingredientsForSteps } from "@/lib/recipe-keeper/stepIngredients";

describe("ingredientKeys", () => {
  it.each([
    ["1 cup butter, softened", ["butter"]],
    ["2 1/4 cups all-purpose flour", ["flour"]],
    ["4 cloves garlic, minced", ["garlic"]],
    ["4 chicken thighs, bone-in, skin on ((~250g/8oz each) (Note 1))", ["thighs", "chicken"]],
    ["2 large eggs, room temperature", ["eggs"]],
    ["1 (28 ounce) can crushed tomatoes", ["tomatoes"]],
    ["2 cups semisweet chocolate chips", ["chips", "chocolate"]],
    ["1/2 cup of milk", ["milk"]],
    ["Salt to taste", ["salt"]],
    ["1 tbsp butter or margarine", ["butter"]],
    ["2-3 tbsp olive oil", ["oil"]],
  ])("%s → %j", (line, keys) => {
    expect(ingredientKeys(line)).toEqual(keys);
  });

  it("gives nothing for lines without a usable name", () => {
    expect(ingredientKeys("2")).toEqual([]);
    expect(ingredientKeys("")).toEqual([]);
  });
});

describe("ingredientsForSteps", () => {
  const ingredients = [
    "For the dough:",
    "2 1/4 cups all-purpose flour",
    "1 cup butter, softened",
    "2 large eggs",
    "1 tsp salt",
    "4 chicken thighs",
    "2 cups chocolate chips",
    "3 tomatoes",
    "1 cup blueberries",
  ];
  const isHeading = (line: string) => line.endsWith(":");

  it("matches each step to the ingredients it names, including plurals", () => {
    const steps = [
      "Cream the butter and sugar, then beat in the egg.",
      "Whisk the flour with the salt.",
      "Brown the chicken skin-side down.",
      "Fold in the chocolate chips and a tomato.",
      "Scatter over the blueberry halves.",
      "Bake for 12 minutes.",
    ];
    expect(ingredientsForSteps(steps, ingredients, isHeading)).toEqual([[2, 3], [1, 4], [5], [6, 7], [8], []]);
  });

  it("skips sub-headings even when a step mentions them", () => {
    expect(ingredientsForSteps(["Make the dough."], ["Dough:", "1 cup flour"], isHeading)).toEqual([[]]);
  });

  it("doesn't match inside other words", () => {
    expect(ingredientsForSteps(["Saltine crackers on top."], ["1 tsp salt"])).toEqual([[]]);
  });
});
