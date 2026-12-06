import { describe, expect, it } from "vitest";
import { parseRecipeText } from "@/lib/recipe-keeper/parseText";

describe("parseRecipeText with headings", () => {
  const text = `Lemon Garlic Chicken
Serves 4

Ingredients:
- 4 chicken thighs
• 2 lemons, juiced
1 ½ tsp salt
For the sauce
3 tbsp butter

## Instructions
1. Season the chicken.
2) Sear 5 minutes per side.
Step 3: Add lemon and butter.

Notes
Leftovers keep 3 days.`;

  const { recipe, hadSections } = parseRecipeText(text);

  it("finds the title and servings", () => {
    expect(hadSections).toBe(true);
    expect(recipe.title).toBe("Lemon Garlic Chicken");
    expect(recipe.servings).toBe("4 servings");
  });

  it("splits ingredients, keeping sub-headings and stripping bullets", () => {
    expect(recipe.ingredients).toEqual([
      "4 chicken thighs",
      "2 lemons, juiced",
      "1 ½ tsp salt",
      "For the sauce",
      "3 tbsp butter",
    ]);
  });

  it("splits steps, strips numbering, and stops at Notes", () => {
    expect(recipe.steps).toEqual(["Season the chicken.", "Sear 5 minutes per side.", "Add lemon and butter."]);
  });
});

describe("parseRecipeText on a social caption", () => {
  it("guesses without headings and drops hashtag lines", () => {
    const caption = `Easiest 10-minute noodles 🍜
2 packs ramen
1 tbsp soy sauce
1 tsp chili oil
Cook the noodles, then toss everything together with a splash of the cooking water until glossy.
#ramen #easyrecipes`;
    const { recipe, hadSections } = parseRecipeText(caption);
    expect(hadSections).toBe(false);
    expect(recipe.title).toBe("Easiest 10-minute noodles 🍜");
    expect(recipe.ingredients).toEqual(["2 packs ramen", "1 tbsp soy sauce", "1 tsp chili oil"]);
    expect(recipe.steps).toHaveLength(1);
  });
});

describe("parseRecipeText edge cases", () => {
  it("never throws and falls back to a title", () => {
    expect(parseRecipeText("").recipe.title).toBe("Untitled recipe");
    expect(parseRecipeText("", "Page Title").recipe.title).toBe("Page Title");
  });

  it("picks the real ingredient list over a table-of-contents heading", () => {
    const text = `Best Brownies
Jump to:
- Ingredients
- Instructions
Why these brownies are great, a long story about my grandmother and her kitchen.
Ingredients
1 cup sugar
½ cup butter
2 eggs
Instructions
Mix everything.
Bake 25 minutes.`;
    const { recipe } = parseRecipeText(text);
    expect(recipe.ingredients).toEqual(["1 cup sugar", "½ cup butter", "2 eggs"]);
    expect(recipe.steps).toEqual(["Mix everything.", "Bake 25 minutes."]);
  });

  it("reads 'Makes 12 cookies' as servings", () => {
    expect(parseRecipeText("Cookies\nMakes 12 cookies\nIngredients\n1 cup flour").recipe.servings).toBe(
      "12 cookies"
    );
  });
});
