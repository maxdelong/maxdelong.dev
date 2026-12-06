import { describe, expect, it } from "vitest";
import {
  buildBookmarklet,
  draftFromBookmark,
  HASH_PREFIX,
  parseBookmarkPayload,
} from "@/lib/recipe-keeper/bookmarklet";
import type { BookmarkPayload } from "@/lib/recipe-keeper/types";

function hashOf(payload: unknown): string {
  return HASH_PREFIX + encodeURIComponent(JSON.stringify(payload));
}

const structured: BookmarkPayload = {
  v: 1,
  url: "https://www.example.com/soup",
  jsonLd: ['{"@type":"Recipe","name":"Soup","recipeIngredient":["water"],"recipeInstructions":"Boil."}'],
  title: "Soup | Example",
  image: "https://cdn.example.com/soup.jpg",
  description: "",
  text: "",
};

describe("buildBookmarklet", () => {
  it("builds a javascript: link that targets this site's recipe page", () => {
    const href = buildBookmarklet("http://localhost:3000");
    expect(href.startsWith("javascript:")).toBe(true);
    const source = decodeURIComponent(href.slice("javascript:".length));
    expect(source).toContain('"http://localhost:3000" + "/recipe-keeper#import="');
    expect(() => new Function(source)).not.toThrow();
  });
});

describe("bookmarklet end to end", () => {
  it("reads a recipe page and opens Recipe Keeper with a payload it can parse", () => {
    document.head.innerHTML = `
      <meta property="og:image" content="https://cdn.example.com/pie.jpg">
      <script type="application/ld+json">{"@type":"Organization","name":"Ignore me"}</script>
      <script type="application/ld+json">{"@type":"Recipe","name":"Pie","recipeIngredient":["apples"],"recipeInstructions":"Bake."}</script>`;
    document.title = "Pie | Example";
    let opened = "";
    const originalOpen = window.open;
    window.open = ((url: string) => {
      opened = url;
      return {} as Window;
    }) as typeof window.open;

    try {
      const source = decodeURIComponent(buildBookmarklet("https://maxdelong.dev").slice("javascript:".length));
      new Function(source)();
    } finally {
      window.open = originalOpen;
    }

    expect(opened.startsWith("https://maxdelong.dev/recipe-keeper#import=")).toBe(true);
    const payload = parseBookmarkPayload(opened.slice(opened.indexOf("#")));
    expect(payload?.jsonLd).toHaveLength(1);
    expect(draftFromBookmark(payload!)?.recipe).toMatchObject({
      title: "Pie",
      imageUrl: "https://cdn.example.com/pie.jpg",
    });
  });
});

describe("parseBookmarkPayload", () => {
  it("round-trips a payload", () => {
    expect(parseBookmarkPayload(hashOf(structured))).toEqual(structured);
  });

  it.each(["", "#other", `${HASH_PREFIX}%E0%A4%A`, `${HASH_PREFIX}not-json`, hashOf({ v: 2 }), hashOf("x")])(
    "rejects %j",
    (hash) => {
      expect(parseBookmarkPayload(hash)).toBeNull();
    }
  );

  it("drops wrong types and truncates oversized text", () => {
    const payload = parseBookmarkPayload(hashOf({ v: 1, url: 5, jsonLd: ["{}", 7], text: "x".repeat(70_000) }));
    expect(payload).toMatchObject({ url: "", jsonLd: ["{}"], title: "" });
    expect(payload?.text).toHaveLength(60_000);
  });
});

describe("draftFromBookmark", () => {
  it("uses structured data when present", () => {
    const result = draftFromBookmark(structured);
    expect(result?.guessed).toBe(false);
    expect(result?.recipe).toMatchObject({
      title: "Soup",
      imageUrl: "https://cdn.example.com/soup.jpg",
      sourceUrl: "https://www.example.com/soup",
      sourceName: "example.com",
    });
  });

  it("guesses from page text otherwise", () => {
    const result = draftFromBookmark({
      ...structured,
      jsonLd: [],
      text: "Chatty intro\nIngredients\n2 cups rice\nDirections\nRinse and cook.",
    });
    expect(result?.guessed).toBe(true);
    expect(result?.recipe.title).toBe("Soup");
    expect(result?.recipe.ingredients).toEqual(["2 cups rice"]);
  });

  it("returns null when nothing looks like a recipe, and ignores non-http URLs", () => {
    expect(draftFromBookmark({ ...structured, jsonLd: [], text: "Just a page." })).toBeNull();
    const result = draftFromBookmark({ ...structured, url: "javascript:alert(1)", image: "javascript:x" });
    expect(result?.recipe.sourceUrl).toBeNull();
    expect(result?.recipe.imageUrl).toBeNull();
  });
});
