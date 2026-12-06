// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type AiRecipe,
  type AskModel,
  buildPrompt,
  estimateTokens,
  MAX_INPUT_CHARS,
  readRecipeWithAi,
  TokenBudget,
  usableAiRecipe,
} from "@/lib/recipe-keeper/ai";

const found: AiRecipe = {
  found: true,
  title: " Caption  Cookies ",
  servings: " 12 cookies ",
  prepMinutes: 10,
  cookMinutes: 12,
  totalMinutes: null,
  ingredients: ["For the dough:", " 1 cup  flour ", "", "2 eggs"],
  steps: ["1. Mix it.", "Step 2: Bake for 12 minutes.", "  "],
  notes: "  Keeps 3 days.  \n\n Swap butter for oil. ",
};

const input = { text: "cookies!! 1 cup flour, 2 eggs. mix and bake", title: "", site: "" };

afterEach(() => {
  vi.restoreAllMocks();
});

describe("TokenBudget", () => {
  const morning = new Date("2026-12-05T08:00:00Z");

  it("reserves only what fits and settles to the real count", () => {
    const budget = new TokenBudget(1_000);
    expect(budget.reserve(800, morning)).toBe(true);
    expect(budget.reserve(300, morning)).toBe(false);
    budget.settle(800, 200, morning);
    expect(budget.left(morning)).toBe(800);
    expect(budget.reserve(300, morning)).toBe(true);
  });

  it("starts fresh each day", () => {
    const budget = new TokenBudget(1_000);
    budget.reserve(1_000, morning);
    expect(budget.reserve(1, morning)).toBe(false);
    expect(budget.reserve(1, new Date("2026-12-06T00:00:01Z"))).toBe(true);
  });
});

describe("buildPrompt", () => {
  it("wraps the page text and names the page", () => {
    const prompt = buildPrompt({ text: "Some text", title: "Cookies", site: "example.com" });
    expect(prompt).toContain("Page title: Cookies");
    expect(prompt).toContain("Site: example.com");
    expect(prompt).toContain("<page>\nSome text\n</page>");
    expect(prompt).not.toContain("cut off");
  });

  it("cuts long text and says so", () => {
    const prompt = buildPrompt({ text: "x".repeat(MAX_INPUT_CHARS + 500), title: "", site: "" });
    expect(prompt).toContain("cut off");
    expect(prompt.length).toBeLessThan(MAX_INPUT_CHARS + 200);
  });
});

describe("usableAiRecipe", () => {
  it("tidies lines, drops step numbers and blank entries", () => {
    expect(usableAiRecipe(found)).toEqual({
      found: true,
      title: "Caption Cookies",
      servings: "12 cookies",
      prepMinutes: 10,
      cookMinutes: 12,
      totalMinutes: null,
      ingredients: ["For the dough:", "1 cup flour", "2 eggs"],
      steps: ["Mix it.", "Bake for 12 minutes."],
      notes: "Keeps 3 days.\nSwap butter for oil.",
    });
  });

  it("rejects answers without a recipe", () => {
    expect(usableAiRecipe({ ...found, found: false })).toBeNull();
    expect(usableAiRecipe({ ...found, ingredients: ["For the dough:"] })).toBeNull();
    expect(usableAiRecipe({ ...found, steps: [] })).toBeNull();
  });

  it("drops impossible times", () => {
    expect(usableAiRecipe({ ...found, prepMinutes: -5, cookMinutes: 0 })).toMatchObject({
      prepMinutes: null,
      cookMinutes: null,
    });
  });
});

describe("readRecipeWithAi", () => {
  it("returns the tidied recipe and counts the tokens used", async () => {
    const budget = new TokenBudget(100_000);
    const ask: AskModel = vi.fn(async () => ({ recipe: found, tokens: 1_234 }));
    const recipe = await readRecipeWithAi(input, ask, budget);
    expect(recipe?.title).toBe("Caption Cookies");
    expect(budget.left()).toBe(100_000 - 1_234);
  });

  it("skips the call when the day's tokens are used up", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const budget = new TokenBudget(estimateTokens(buildPrompt(input)) - 1);
    const ask: AskModel = vi.fn();
    expect(await readRecipeWithAi(input, ask, budget)).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });

  it("falls back to null and frees the hold when the call fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const budget = new TokenBudget(100_000);
    const ask: AskModel = vi.fn(async () => {
      throw new Error("Could not resolve authentication method");
    });
    expect(await readRecipeWithAi(input, ask, budget)).toBeNull();
    expect(budget.left()).toBe(100_000);
  });

  it("returns null for a refusal or an answer with no recipe", async () => {
    const budget = new TokenBudget(100_000);
    expect(await readRecipeWithAi(input, async () => ({ recipe: null, tokens: 50 }), budget)).toBeNull();
    expect(await readRecipeWithAi(input, async () => ({ recipe: { ...found, found: false }, tokens: 50 }), budget)).toBeNull();
    expect(budget.left()).toBe(100_000 - 100);
  });

  it("doesn't call the model for empty text", async () => {
    const ask: AskModel = vi.fn();
    expect(await readRecipeWithAi({ ...input, text: "  " }, ask, new TokenBudget(100_000))).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });
});
