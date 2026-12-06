import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/app/recipe-keeper/actions", () => ({
  importRecipe: vi.fn(),
  readRecipeText: vi.fn(async () => null),
}));

import { readRecipeText } from "@/app/recipe-keeper/actions";
import { Library } from "@/components/recipe-keeper/Library";
import { RecipeDetail } from "@/components/recipe-keeper/RecipeDetail";
import { RecipeView } from "@/components/recipe-keeper/RecipeView";
import { emptyDraft } from "@/lib/recipe-keeper/library";
import { defaultLabelId } from "@/lib/recipe-keeper/labels";
import { LABELS_KEY, loadLabels, loadRecipes, serializeRecipes, STORAGE_KEY } from "@/lib/recipe-keeper/storage";

const recipe = {
  ...emptyDraft(),
  id: "r1",
  savedAt: "2026-12-05T00:00:00Z",
  updatedAt: "2026-12-05T00:00:00Z",
  folderIds: [] as string[],
  tagIds: [] as string[],
  title: "Garlic Pasta",
  servings: "4 servings",
  totalMinutes: 25,
  ingredients: ["For the sauce:", "1 ½ cups cream", "2-3 cloves garlic", "Salt to taste"],
  steps: ["Boil.", "Whisk the cream and garlic."],
  sourceUrl: "https://example.com/p",
  sourceName: "Example",
  note: "Half the salt",
};

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.mocked(readRecipeText).mockClear();
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

describe("Recipe Keeper screens", () => {
  it("RecipeView scales, ticks and opens cook mode", () => {
    render(<RecipeView recipe={recipe} />);
    expect(screen.getAllByText("1 ½ cups cream").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByLabelText("More servings"));
    fireEvent.click(screen.getByLabelText("More servings"));
    fireEvent.click(screen.getByLabelText("More servings"));
    fireEvent.click(screen.getByLabelText("More servings"));
    // Scaled in the ingredient list and in the amounts shown beside each step.
    expect(screen.getAllByText("3 cups cream")).toHaveLength(2);
    expect(screen.getAllByText("4-6 cloves garlic")).toHaveLength(2);
    expect(screen.getByText("Salt to taste")).toBeTruthy();
    expect(screen.getByText("For the sauce")).toBeTruthy();
    fireEvent.click(screen.getAllByText("3 cups cream")[0]);
    expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(1);
    fireEvent.click(screen.getByText(/Start cooking/));
    expect(screen.getByText("Step 1 of 2")).toBeTruthy();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("Step 2 of 2")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByText("Step 2 of 2")).toBeNull();
  });

  it("Library shows the empty state and splits pasted text when AI isn't available", async () => {
    render(<Library />);
    expect(screen.getByText("Your recipe box is empty")).toBeTruthy();
    fireEvent.click(screen.getByText("Add your first recipe"));
    expect(screen.getByText(/Save to Recipe Keeper/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Paste text" }));
    fireEvent.change(screen.getByLabelText("Recipe text"), {
      target: { value: "Toast\nIngredients\n2 slices bread\nInstructions\nToast it." },
    });
    fireEvent.click(screen.getByText("Split it up"));
    expect(await screen.findByText(/We guessed this one/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Notes" }), { target: { value: "Rye is best" } });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    fireEvent.click(screen.getByText("Save recipe"));
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain("2 slices bread");
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain("Rye is best");
  });

  it("Library lists and searches saved recipes", () => {
    window.localStorage.setItem(STORAGE_KEY, serializeRecipes([recipe, { ...recipe, id: "r2", title: "Tomato Soup", ingredients: ["tomatoes"] }]));
    render(<Library />);
    expect(screen.getByText("Garlic Pasta")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Search recipes"), { target: { value: "tomato" } });
    expect(screen.queryByText("Garlic Pasta")).toBeNull();
    expect(screen.getByText("Tomato Soup")).toBeTruthy();
  });

  it("Library imports from the bookmark hash", () => {
    const payload = { v: 1, url: "https://ex.com/pie", jsonLd: ['{"@type":"Recipe","name":"Pie","recipeIngredient":["apples"]}'], title: "", image: "", description: "", text: "" };
    window.history.replaceState(null, "", "/recipe-keeper#import=" + encodeURIComponent(JSON.stringify(payload)));
    render(<Library />);
    expect(screen.getByRole("heading", { name: "Pie" })).toBeTruthy();
    expect(window.location.hash).toBe("");
    expect(readRecipeText).not.toHaveBeenCalled();
  });

  it("Library asks AI when the bookmarked page has no recipe data", async () => {
    vi.mocked(readRecipeText).mockResolvedValueOnce({
      guessed: true,
      byAi: true,
      recipe: { ...emptyDraft(), title: "Caption Cookies", ingredients: ["1 cup flour"], steps: ["Bake."] },
    });
    const payload = { v: 1, url: "https://social.example/p/1", jsonLd: [], title: "", image: "", description: "cookies!! flour, bake", text: "" };
    window.history.replaceState(null, "", "/recipe-keeper#import=" + encodeURIComponent(JSON.stringify(payload)));
    render(<Library />);
    expect(screen.getByText(/Reading the recipe from that page/)).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Caption Cookies" })).toBeTruthy();
    expect(screen.getByText(/AI read this one/)).toBeTruthy();
    expect(readRecipeText).toHaveBeenCalledTimes(1);
    expect(vi.mocked(readRecipeText).mock.calls[0][0]).toMatchObject({ url: "https://social.example/p/1" });
  });

  it("RecipeDetail edits and deletes", () => {
    window.localStorage.setItem(STORAGE_KEY, serializeRecipes([recipe]));
    render(<RecipeDetail id="r1" />);
    fireEvent.click(screen.getByLabelText("Recipe options"));
    fireEvent.click(screen.getByRole("menuitem", { name: /Edit/ }));
    fireEvent.change(screen.getByDisplayValue("Half the salt"), { target: { value: "No salt" } });
    fireEvent.click(screen.getByText("Save changes"));
    expect(screen.getByText("No salt")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Recipe options"));
    fireEvent.click(screen.getByRole("menuitem", { name: /Delete/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toContain("Garlic Pasta");
  });

  it("RecipeDetail saves a note in place without clearing ticks", () => {
    window.localStorage.setItem(STORAGE_KEY, serializeRecipes([{ ...recipe, note: "" }]));
    render(<RecipeDetail id="r1" />);
    fireEvent.click(screen.getAllByText("1 ½ cups cream")[0]);
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Notes" }), { target: { value: "Use less garlic" } });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    expect(screen.getByText("Use less garlic")).toBeTruthy();
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain("Use less garlic");
    expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(1);
    fireEvent.click(screen.getByText(/Start cooking/));
    fireEvent.click(screen.getByRole("button", { name: /Ingredients & notes/ }));
    expect(screen.getAllByText("Use less garlic").length).toBeGreaterThan(1);
  });

  it("the notes toolbar formats text and the note shows it formatted", () => {
    window.localStorage.setItem(STORAGE_KEY, serializeRecipes([{ ...recipe, note: "" }]));
    render(<RecipeDetail id="r1" />);
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    const box = screen.getByRole("textbox", { name: "Notes" }) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "Use less salt\nFreeze leftovers" } });
    box.setSelectionRange(4, 8);
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    expect(box.value).toBe("Use **less** salt\nFreeze leftovers");
    box.setSelectionRange(0, box.value.length);
    fireEvent.click(screen.getByRole("button", { name: "Bulleted list" }));
    expect(box.value).toBe("- Use **less** salt\n- Freeze leftovers");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(box.value).toBe("Use **less** salt\nFreeze leftovers");
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    expect(box.value).toBe("- Use **less** salt\n- Freeze leftovers");
    fireEvent.click(screen.getByRole("tab", { name: "Preview" }));
    expect(screen.getByText("less").tagName).toBe("STRONG");
    fireEvent.click(screen.getByRole("tab", { name: "Write" }));
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    expect(screen.getByText("less").tagName).toBe("STRONG");
    expect(screen.getByText("Freeze leftovers").closest("ul")).toBeTruthy();
  });

  it("checklist items in a note can be ticked without editing", () => {
    window.localStorage.setItem(STORAGE_KEY, serializeRecipes([{ ...recipe, note: "- [ ] Buy cream\n- [ ] Buy garlic" }]));
    render(<RecipeDetail id="r1" />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Buy garlic" }));
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain("- [x] Buy garlic");
    expect((screen.getByRole("checkbox", { name: "Buy garlic" }) as HTMLInputElement).checked).toBe(true);
  });

  it("Library exports all recipes and imports a backup", async () => {
    window.localStorage.setItem(STORAGE_KEY, serializeRecipes([recipe]));
    let exported: Blob | null = null;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      exported = blob;
      return "blob:backup";
    });
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<Library />);
    fireEvent.click(screen.getByRole("button", { name: "Export all" }));
    expect(click).toHaveBeenCalled();
    expect(screen.getByText(/Exported 1 recipe\./)).toBeTruthy();
    const text = await exported!.text();
    expect(JSON.parse(text).recipes[0].title).toBe("Garlic Pasta");

    // Clear the browser, then bring the recipes back from the file.
    window.localStorage.clear();
    const backup = JSON.parse(text);
    backup.recipes.push({ ...recipe, id: "22222222-2222-4222-8222-222222222222", title: "Tomato Soup", sourceUrl: null });
    const file = new File([JSON.stringify(backup)], "recipe-keeper-2026-12-05.json", { type: "application/json" });
    fireEvent.change(screen.getByTestId("backup-file"), { target: { files: [file] } });
    expect(await screen.findByText(/2 new recipes added\./)).toBeTruthy();
    expect(screen.getByText("Tomato Soup")).toBeTruthy();
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain("Tomato Soup");
    click.mockRestore();
  });

  it("importing the same backup twice doesn't duplicate, and undo puts things back", async () => {
    const saved = { ...recipe, id: "11111111-1111-4111-8111-111111111111" };
    window.localStorage.setItem(STORAGE_KEY, serializeRecipes([saved]));
    const other = { ...saved, id: "22222222-2222-4222-8222-222222222222", title: "Tomato Soup", sourceUrl: null, ingredients: ["tomatoes"] };
    const file = () =>
      new File([JSON.stringify({ format: "recipe-keeper", version: 1, recipes: [saved, other] })], "backup.json");
    render(<Library />);
    const input = screen.getByTestId("backup-file");

    fireEvent.change(input, { target: { files: [file()] } });
    expect(await screen.findByText(/1 new recipe added, 1 already up to date\./)).toBeTruthy();
    fireEvent.change(input, { target: { files: [file()] } });
    expect(await screen.findByText(/^2 already up to date\.$/)).toBeTruthy();
    expect(screen.getAllByText("Tomato Soup")).toHaveLength(1);

    fireEvent.change(input, { target: { files: [new File([JSON.stringify({ format: "recipe-keeper", version: 1, recipes: [{ ...other, id: "33333333-3333-4333-8333-333333333333", title: "Bread", ingredients: ["flour"] }] })], "b.json")] } });
    fireEvent.click(await screen.findByRole("button", { name: "Undo import" }));
    expect(screen.getByText(/Import undone/)).toBeTruthy();
    expect(screen.queryByText("Bread")).toBeNull();
    expect(screen.getByText("Tomato Soup")).toBeTruthy();
  });

  it("a deleted recipe isn't brought back by an old backup unless asked", async () => {
    const saved = { ...recipe, id: "11111111-1111-4111-8111-111111111111" };
    const backup = new File([JSON.stringify({ format: "recipe-keeper", version: 1, recipes: [saved] })], "backup.json");
    window.localStorage.setItem(STORAGE_KEY, serializeRecipes([saved]));
    const detail = render(<RecipeDetail id={saved.id} />);
    fireEvent.click(screen.getByLabelText("Recipe options"));
    fireEvent.click(screen.getByRole("menuitem", { name: /Delete/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    detail.unmount();

    render(<Library />);
    fireEvent.change(screen.getByTestId("backup-file"), { target: { files: [backup] } });
    expect(await screen.findByText(/1 recipe you deleted here left out\./)).toBeTruthy();
    expect(screen.queryByText("Garlic Pasta")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add the deleted one back" }));
    expect(screen.getByText("Garlic Pasta")).toBeTruthy();
  });

  it("Library explains a file that isn't a backup", async () => {
    render(<Library />);
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });
    fireEvent.change(screen.getByTestId("backup-file"), { target: { files: [file] } });
    expect(await screen.findByText(/isn't a Recipe Keeper backup/)).toBeTruthy();
  });

  it("RecipeDetail handles a missing recipe", () => {
    render(<RecipeDetail id="nope" />);
    expect(screen.getByText(/isn't saved in this browser/)).toBeTruthy();
  });

  it("RecipeDetail saves a recipe to folders and tags it, suggesting tags from the recipe", () => {
    const saved = { ...recipe, id: "11111111-1111-4111-8111-111111111111" };
    window.localStorage.setItem(STORAGE_KEY, serializeRecipes([saved]));
    render(<RecipeDetail id={saved.id} />);

    // Folders: a checklist of places to keep the recipe.
    fireEvent.click(screen.getByRole("button", { name: "Save to folder" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Dinner" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Favorites" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("button", { name: "Favorites, Dinner" })).toBeTruthy();

    // Tags: "Pasta" is in the title, so it's suggested.
    fireEvent.click(screen.getByRole("button", { name: "+ Add tags" }));
    const suggested = screen.getByRole("heading", { name: "Suggested" }).parentElement!;
    fireEvent.click(within(suggested).getByRole("button", { name: "+ Pasta" }));
    fireEvent.click(screen.getByRole("button", { name: "+ Italian" }));
    fireEvent.change(screen.getByLabelText("New tag"), { target: { value: "Weeknight" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByRole("button", { name: "✓ Weeknight", pressed: true })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    const [stored] = loadRecipes();
    const weeknight = loadLabels().tags.find((tag) => tag.name === "Weeknight");
    expect(stored.folderIds).toEqual([defaultLabelId("folders", "Dinner"), defaultLabelId("folders", "Favorites")]);
    expect(stored.tagIds).toEqual([defaultLabelId("tags", "Pasta"), defaultLabelId("tags", "Italian"), weeknight?.id]);
    // Tags link to the library filtered by that tag.
    expect(screen.getByRole("link", { name: "Italian" }).getAttribute("href")).toBe(
      `/recipe-keeper?tag=${defaultLabelId("tags", "Italian")}`
    );
    expect(screen.getByRole("button", { name: "Edit tags" })).toBeTruthy();
  });

  it("folders and tags survive export and import into an empty browser, renames included", async () => {
    const dinner = defaultLabelId("folders", "Dinner");
    const chicken = defaultLabelId("tags", "Chicken");
    window.localStorage.setItem(STORAGE_KEY, serializeRecipes([{ ...recipe, id: "11111111-1111-4111-8111-111111111111", folderIds: [dinner], tagIds: [chicken] }]));
    let exported: Blob | null = null;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      exported = blob;
      return "blob:backup";
    });
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const first = render(<Library />);
    fireEvent.click(screen.getByRole("button", { name: "Edit folders & tags" }));
    const rename = screen.getByLabelText("Rename folder Dinner");
    fireEvent.change(rename, { target: { value: "Weeknight dinners" } });
    fireEvent.blur(rename);
    fireEvent.change(screen.getByLabelText("New tag"), { target: { value: "Grandma's" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Add" })[1]);
    fireEvent.click(screen.getByRole("button", { name: "Export all" }));
    const text = await exported!.text();
    first.unmount();

    // A different browser: nothing saved, so it has the starting folders and tags.
    window.localStorage.clear();
    render(<Library />);
    const file = new File([text], "backup.json", { type: "application/json" });
    fireEvent.change(screen.getByTestId("backup-file"), { target: { files: [file] } });
    expect(await screen.findByText(/1 folder or tag added, 1 folder or tag renamed to a newer name/)).toBeTruthy();
    const labels = loadLabels();
    expect(labels.folders.find((folder) => folder.id === dinner)?.name).toBe("Weeknight dinners");
    expect(labels.tags.some((tag) => tag.name === "Grandma's")).toBe(true);
    expect(loadRecipes()[0]).toMatchObject({ folderIds: [dinner], tagIds: [chicken] });
    expect(screen.getByRole("button", { name: /^Weeknight dinners 1/ })).toBeTruthy();
    expect(screen.getByText("Chicken", { selector: "p" })).toBeTruthy();

    // Importing the same file again changes nothing.
    fireEvent.change(screen.getByTestId("backup-file"), { target: { files: [file] } });
    expect(await screen.findByText("1 already up to date.")).toBeTruthy();
    click.mockRestore();
  });

  it("a tag link opens the library filtered to that tag", () => {
    const mexican = defaultLabelId("tags", "Mexican");
    window.sessionStorage.setItem("recipe-keeper:open-folder", defaultLabelId("folders", "Dinner"));
    window.localStorage.setItem(
      STORAGE_KEY,
      serializeRecipes([recipe, { ...recipe, id: "r2", title: "Tacos", tagIds: [mexican] }])
    );
    window.history.replaceState(null, "", `/recipe-keeper?tag=${mexican}`);
    render(<Library />);
    expect(screen.getByText("Tacos")).toBeTruthy();
    expect(screen.queryByText("Garlic Pasta")).toBeNull();
    expect(screen.getByRole("button", { name: "Mexican", pressed: true })).toBeTruthy();
    expect(window.location.search).toBe("");
  });

  it("Library filters by folder and tag, and saves new recipes into the open folder", async () => {
    const dinner = defaultLabelId("folders", "Dinner");
    const mexican = defaultLabelId("tags", "Mexican");
    window.localStorage.setItem(
      STORAGE_KEY,
      serializeRecipes([
        { ...recipe, folderIds: [dinner], tagIds: [] },
        { ...recipe, id: "r2", title: "Tacos", folderIds: [dinner], tagIds: [mexican] },
        { ...recipe, id: "r3", title: "Pancakes" },
      ])
    );
    render(<Library />);
    fireEvent.click(screen.getByRole("button", { name: /^Dinner 2/ }));
    expect(screen.queryByText("Pancakes")).toBeNull();
    expect(screen.getByText("Garlic Pasta")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mexican", pressed: false }));
    expect(screen.queryByText("Garlic Pasta")).toBeNull();
    expect(screen.getByText("Tacos")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    fireEvent.change(screen.getByLabelText("Search recipes"), { target: { value: "mexican" } });
    expect(screen.getByText("Tacos")).toBeTruthy();
    expect(screen.queryByText("Garlic Pasta")).toBeNull();
    fireEvent.change(screen.getByLabelText("Search recipes"), { target: { value: "" } });

    fireEvent.click(screen.getByRole("button", { name: /^Want to try/ }));
    expect(screen.getByText(/Nothing in Want to try yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Add recipe/ }));
    fireEvent.click(screen.getByRole("tab", { name: "Paste text" }));
    fireEvent.change(screen.getByLabelText("Recipe text"), {
      target: { value: "Toast\nIngredients\n2 slices bread\nInstructions\nToast it." },
    });
    fireEvent.click(screen.getByText("Split it up"));
    fireEvent.click(await screen.findByRole("button", { name: "Save to Want to try" }));
    const toast = loadRecipes().find((saved) => saved.title === "Toast");
    expect(toast?.folderIds).toEqual([defaultLabelId("folders", "Want to try")]);
  });

  it("Library renames, adds and deletes folders and tags without deleting recipes", () => {
    const chicken = defaultLabelId("tags", "Chicken");
    window.localStorage.setItem(STORAGE_KEY, serializeRecipes([{ ...recipe, tagIds: [chicken] }]));
    render(<Library />);
    fireEvent.click(screen.getByRole("button", { name: "Edit folders & tags" }));

    const rename = screen.getByLabelText("Rename folder Dinner");
    fireEvent.change(rename, { target: { value: "Weeknight dinners" } });
    fireEvent.blur(rename);
    expect(loadLabels().folders.map((folder) => folder.name)).toContain("Weeknight dinners");

    const taken = screen.getByLabelText("Rename tag Beef");
    fireEvent.change(taken, { target: { value: "chicken" } });
    fireEvent.blur(taken);
    expect(screen.getByText("Another tag already has that name.")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("New folder"), { target: { value: "Lunch" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Add" })[0]);
    expect(loadLabels().folders.at(-1)?.name).toBe("Lunch");

    fireEvent.click(screen.getByRole("button", { name: "Delete tag Chicken" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete from 1 recipe?" }));
    expect(loadLabels().tags.some((tag) => tag.id === chicken)).toBe(false);
    expect(loadRecipes()[0]).toMatchObject({ title: "Garlic Pasta", tagIds: [] });
    expect(window.localStorage.getItem(LABELS_KEY)).toContain(chicken);
  });
});
