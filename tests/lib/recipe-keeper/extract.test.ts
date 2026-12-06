import { describe, expect, it } from "vitest";
import { findRecipeJsonLd, normalizeRecipe, readJsonLdBlocks } from "@/lib/recipe-keeper/extract";

const PAGE = "https://www.example.com/recipes/garlic-pasta/";

function page(...blocks: string[]): string {
  return `<html><head>${blocks
    .map((block) => `<script type="application/ld+json">${block}</script>`)
    .join("")}</head><body></body></html>`;
}

const yoastGraph = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebPage", name: "Garlic Pasta - Example" },
    { "@type": "Organization", name: "Example Kitchen" },
    {
      "@type": "Recipe",
      name: "Garlic Butter Pasta &amp; Herbs",
      image: ["https://cdn.example.com/pasta-1x1.jpg", "https://cdn.example.com/pasta-4x3.jpg"],
      recipeYield: ["4", "4 servings"],
      prepTime: "PT10M",
      cookTime: "PT15M",
      totalTime: "PT25M",
      recipeIngredient: ["12 oz spaghetti", "4 cloves garlic, minced", "  ", "2 tbsp <strong>butter</strong>"],
      recipeInstructions: [
        {
          "@type": "HowToSection",
          name: "Pasta",
          itemListElement: [
            { "@type": "HowToStep", text: "Boil the pasta." },
            { "@type": "HowToStep", text: "Drain, saving &frac12; cup water." },
          ],
        },
        { "@type": "HowToSection", name: "Sauce", itemListElement: [{ "@type": "HowToStep", text: "Melt butter." }] },
      ],
      publisher: { "@type": "Organization", name: "Example Kitchen" },
      url: "https://www.example.com/recipes/garlic-pasta/#recipe",
    },
  ],
});

describe("readJsonLdBlocks", () => {
  it("finds JSON-LD scripts regardless of attribute quoting, case and order", () => {
    const html = `<script type='application/ld+json'>{"a":1}</script>
      <script class="x" TYPE="Application/LD+JSON">{"b":2}</script>
      <script type="text/javascript">var x = 1;</script>`;
    expect(readJsonLdBlocks(html)).toEqual(['{"a":1}', '{"b":2}']);
  });
});

describe("findRecipeJsonLd", () => {
  it("finds a Recipe inside @graph", () => {
    expect(findRecipeJsonLd(page(yoastGraph))?.name).toBe("Garlic Butter Pasta &amp; Herbs");
  });

  it("finds a Recipe in a top-level array, with a multi-type @type", () => {
    const html = page(JSON.stringify([{ "@type": "BreadcrumbList" }, { "@type": ["Recipe", "NewsArticle"], name: "Soup" }]));
    expect(findRecipeJsonLd(html)?.name).toBe("Soup");
  });

  it("finds a Recipe nested as a page's mainEntity, with a schema.org URL type", () => {
    const html = page(JSON.stringify({ "@type": "WebPage", mainEntity: { "@type": "http://schema.org/Recipe", name: "Stew" } }));
    expect(findRecipeJsonLd(html)?.name).toBe("Stew");
  });

  it("skips broken blocks and tolerates raw newlines inside strings", () => {
    const html = page("{ not json", '{"@type":"Recipe","name":"Line\nbreak"}');
    expect(findRecipeJsonLd(html)?.name).toBe("Line break");
  });

  it("returns null when there is no recipe", () => {
    expect(findRecipeJsonLd(page(JSON.stringify({ "@type": "Article" })))).toBeNull();
    expect(findRecipeJsonLd("<html></html>")).toBeNull();
  });
});

describe("normalizeRecipe", () => {
  const node = findRecipeJsonLd(page(yoastGraph))!;
  const recipe = normalizeRecipe(node, PAGE)!;

  it("cleans the title and decodes entities", () => {
    expect(recipe.title).toBe("Garlic Butter Pasta & Herbs");
  });

  it("takes the first image and the most readable yield", () => {
    expect(recipe.imageUrl).toBe("https://cdn.example.com/pasta-1x1.jpg");
    expect(recipe.servings).toBe("4 servings");
  });

  it("parses times", () => {
    expect([recipe.prepMinutes, recipe.cookMinutes, recipe.totalMinutes]).toEqual([10, 15, 25]);
  });

  it("cleans ingredients and drops empty ones", () => {
    expect(recipe.ingredients).toEqual(["12 oz spaghetti", "4 cloves garlic, minced", "2 tbsp butter"]);
  });

  it("flattens HowToSections into ordered steps", () => {
    expect(recipe.steps).toEqual(["Boil the pasta.", "Drain, saving ½ cup water.", "Melt butter."]);
  });

  it("keeps the recipe url and publisher", () => {
    expect(recipe.sourceUrl).toBe("https://www.example.com/recipes/garlic-pasta/#recipe");
    expect(recipe.sourceName).toBe("Example Kitchen");
    expect(recipe.note).toBe("");
  });

  it("splits a single instructions string with HTML paragraphs", () => {
    const result = normalizeRecipe(
      { "@type": "Recipe", name: "Toast", recipeInstructions: "<p>Toast the bread.</p><p>Butter it.</p>" },
      PAGE
    );
    expect(result?.steps).toEqual(["Toast the bread.", "Butter it."]);
  });

  it("splits a one-line numbered instructions string", () => {
    const result = normalizeRecipe(
      { "@type": "Recipe", name: "Eggs", recipeInstructions: "1. Crack eggs. 2. Whisk. 3) Cook gently." },
      PAGE
    );
    expect(result?.steps).toEqual(["Crack eggs.", "Whisk.", "Cook gently."]);
  });

  it("accepts an ImageObject, numeric yield, and relative image URLs", () => {
    const result = normalizeRecipe(
      {
        "@type": "Recipe",
        name: "Cake",
        image: { "@type": "ImageObject", url: "/img/cake.jpg" },
        recipeYield: 8,
        recipeIngredient: ["flour"],
      },
      PAGE
    );
    expect(result?.imageUrl).toBe("https://www.example.com/img/cake.jpg");
    expect(result?.servings).toBe("8 servings");
  });

  it("rejects non-http images and uses the hostname when there is no publisher", () => {
    const result = normalizeRecipe(
      { "@type": "Recipe", name: "Cake", image: "javascript:alert(1)", recipeIngredient: ["flour"] },
      PAGE
    );
    expect(result?.imageUrl).toBeNull();
    expect(result?.sourceName).toBe("example.com");
  });

  it("falls back to prep + cook when total time is missing", () => {
    const result = normalizeRecipe(
      { "@type": "Recipe", name: "Rice", prepTime: "PT5M", cookTime: "PT20M", recipeIngredient: ["rice"] },
      PAGE
    );
    expect(result?.totalMinutes).toBe(25);
  });

  it("returns null without a title or without any ingredients and steps", () => {
    expect(normalizeRecipe({ "@type": "Recipe", recipeIngredient: ["x"] }, PAGE)).toBeNull();
    expect(normalizeRecipe({ "@type": "Recipe", name: "Empty" }, PAGE)).toBeNull();
  });
});
