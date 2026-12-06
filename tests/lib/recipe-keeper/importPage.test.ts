import { describe, expect, it } from "vitest";
import { cleanPageTitle, draftFromAi, draftFromHtml, pageDetails, pageText } from "@/lib/recipe-keeper/importPage";

const URL_ = "https://www.example.com/r/soup";

describe("draftFromHtml with structured data", () => {
  it("returns an exact recipe, filling the photo from og:image and the source from the canonical link", () => {
    const html = `<head>
      <link rel="canonical" href="https://example.com/r/soup">
      <meta property="og:image" content="https://cdn.example.com/soup.jpg">
      <script type="application/ld+json">{"@type":"Recipe","name":"Soup","recipeIngredient":["water"],"recipeInstructions":"Boil."}</script>
    </head>`;
    const result = draftFromHtml(html, URL_);
    expect(result?.guessed).toBe(false);
    expect(result?.recipe).toMatchObject({
      title: "Soup",
      imageUrl: "https://cdn.example.com/soup.jpg",
      sourceUrl: "https://example.com/r/soup",
      sourceName: "example.com",
    });
  });
});

describe("draftFromHtml guessing from page text", () => {
  it("guesses from Ingredients/Instructions headings and marks it", () => {
    const html = `<head><title>Grandma's Soup - Example Blog</title>
      <meta property="og:site_name" content="Example Blog"></head>
      <body><article>
        <p>A long intro about soup and family and the rain outside my window.</p>
        <h2>Ingredients</h2><ul><li>2 carrots</li><li>1 onion</li></ul>
        <h2>Instructions</h2><ol><li>Chop.</li><li>Simmer 30 minutes.</li></ol>
      </article></body>`;
    const result = draftFromHtml(html, URL_);
    expect(result?.guessed).toBe(true);
    expect(result?.recipe).toMatchObject({
      title: "Grandma's Soup",
      ingredients: ["2 carrots", "1 onion"],
      steps: ["Chop.", "Simmer 30 minutes."],
      sourceUrl: URL_,
      sourceName: "Example Blog",
    });
  });

  it("falls back to a caption in og:description", () => {
    const html = `<head><meta property="og:title" content="Chef on Social">
      <meta property="og:description" content="Quick salsa&#10;Ingredients&#10;3 tomatoes&#10;1 onion&#10;Method&#10;Chop and mix."></head>
      <body><p>Log in to see more.</p></body>`;
    const result = draftFromHtml(html, URL_);
    expect(result?.guessed).toBe(true);
    expect(result?.recipe.ingredients).toEqual(["3 tomatoes", "1 onion"]);
    expect(result?.recipe.steps).toEqual(["Chop and mix."]);
  });

  it("returns null for a page with no recipe", () => {
    const html = `<head><title>About us</title></head><body><article>
      <p>We are a company that has been making things since a very long time ago, in a land far away.</p>
      <p>Our mission is to make the best widgets for everyone, everywhere, all the time, forever.</p>
    </article></body>`;
    expect(draftFromHtml(html, URL_)).toBeNull();
  });
});

describe("cleanPageTitle", () => {
  it("drops a trailing site name", () => {
    expect(cleanPageTitle("Garlic Pasta | Serious Eats", "Serious Eats")).toBe("Garlic Pasta");
    expect(cleanPageTitle("Garlic Pasta - example.com", "")).toBe("Garlic Pasta");
    expect(cleanPageTitle("Salt - Fat - Acid", "")).toBe("Salt - Fat - Acid");
  });
});

describe("AI fallback helpers", () => {
  const facts = {
    pageUrl: "https://www.example.com/p/cookies",
    jsonLd: [],
    title: "Cookies | Example",
    siteName: "Example",
    image: "https://cdn.example.com/c.jpg",
    description: "Best cookies ever. 1 cup flour",
    canonical: null,
    lines: ["Home", "Cookies", "Mix and bake."],
  };

  it("puts the description before the page text unless the page already has it", () => {
    expect(pageText(facts)).toBe("Best cookies ever. 1 cup flour\n\nHome\nCookies\nMix and bake.");
    expect(pageText({ ...facts, lines: ["Best cookies ever. 1 cup flour", "Mix."] })).toBe(
      "Best cookies ever. 1 cup flour\nMix."
    );
    expect(pageText({ ...facts, lines: [] })).toBe("Best cookies ever. 1 cup flour");
  });

  it("builds a reviewable recipe marked as read by AI", () => {
    const result = draftFromAi(
      {
        found: true,
        title: "",
        servings: "12",
        prepMinutes: 10,
        cookMinutes: 12,
        totalMinutes: null,
        ingredients: ["1 cup flour"],
        steps: ["Bake."],
        notes: "Freeze the dough for up to a month.",
      },
      pageDetails(facts)
    );
    expect(result).toMatchObject({ guessed: true, byAi: true });
    expect(result.recipe).toMatchObject({
      title: "Cookies",
      imageUrl: "https://cdn.example.com/c.jpg",
      totalMinutes: 22,
      sourceUrl: "https://www.example.com/p/cookies",
      sourceName: "Example",
      note: "Freeze the dough for up to a month.",
    });
  });
});
