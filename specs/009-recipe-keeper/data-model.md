# Data Model: Recipe Keeper

All types live in `lib/recipe-keeper/types.ts`. Nothing is stored on the
server. Saved recipes live in the visitor's `localStorage` (research §7).

## RecipeDraft

A recipe before it is saved. It comes from an import, a blank manual-entry
form, or an edit of a saved recipe.

| Field | Type | Rules |
|-------|------|-------|
| `title` | `string` | Required, trimmed, not empty. |
| `imageUrl` | `string \| null` | An `http(s)` URL or null. |
| `servings` | `string \| null` | Plain text such as "4 servings". Null if missing. |
| `prepMinutes` | `number \| null` | Whole minutes, greater than 0, or null. |
| `cookMinutes` | `number \| null` | Same rules. |
| `totalMinutes` | `number \| null` | Same rules. Falls back to prep + cook when the source gives both but no total. |
| `ingredients` | `string[]` | One ingredient per entry, trimmed, no empty strings. |
| `steps` | `string[]` | One step per entry, in order, trimmed, no empty strings. |
| `sourceUrl` | `string \| null` | The canonical URL of the page it came from. Null for hand-entered recipes. |
| `sourceName` | `string \| null` | The site's name (`publisher.name`, otherwise the hostname without `www.`). Null for hand-entered recipes. |
| `note` | `string` | The visitor's personal note. Empty string by default. |

**Valid to save**: The title is not empty, and there is at least one
ingredient or at least one step. The same rule decides "no recipe found" on
import (research §6).

## Recipe

A saved recipe: a `RecipeDraft` plus these fields.

| Field | Type | Rules |
|-------|------|-------|
| `id` | `string` | `crypto.randomUUID()`, assigned when first saved. Never changes. |
| `savedAt` | `string` | ISO timestamp of the first save. Never changes. |
| `updatedAt` | `string` | ISO timestamp of the latest save or edit, including changing its folders or tags. |
| `folderIds` | `string[]` | Ids from `Labels.folders`, each once. Recipes saved before 2026-12-05 have none and read as `[]`. |
| `tagIds` | `string[]` | Ids from `Labels.tags`, each once. Same as above. |

`id` values made before 2026-12-05 on an insecure origin were 32 hex characters;
they are converted to UUIDs on load (`lib/recipe-keeper/ids.ts`).

**Export and import**: see [contracts/backup-file.md](./contracts/backup-file.md).

**Lifecycle**: draft → saved → edited (any number of times) → deleted. Deleting
removes the recipe from storage entirely. There is no trash or undo in v1.

## Labels (folders and tags)

```text
localStorage["recipe-keeper:labels"] = JSON of
{ version: 1, folders: Label[], tags: Label[], deleted: string[] }
Label = { id: string, name: string, updatedAt: string }
```

Code: `lib/recipe-keeper/labels.ts`.

- `id` is a UUID. The starting folders and tags get ids made from their kind and
  name (`defaultLabelId`), so every browser gives "Chicken" the same id. Ones the
  visitor adds get `newId()`.
- `name` is trimmed, single-spaced and at most 40 characters. It is unique within
  folders and within tags, ignoring case. Adding a name that exists returns the
  existing one.
- `updatedAt` is when it was added or last renamed (ISO 8601, UTC). The starting
  ones have `DEFAULT_LABEL_TIME`, earlier than any real edit, and so does a label
  saved before this field existed.
- The lists are in display order; new ones go at the end.
- `deleted` keeps the ids of deleted folders and tags (the last 1,000), so an
  import doesn't bring them back.
- While the key is missing, the starting lists are used: folders Favorites,
  Dinner and Want to try, and the tags in `DEFAULT_TAGS`. Once anything is saved,
  the stored lists are used as they are, even if empty.
- Deleting a folder or tag removes its id from every recipe without changing
  their `updatedAt`, since the recipe itself wasn't edited.
- The open folder is remembered for the visit in
  `sessionStorage["recipe-keeper:open-folder"]`.

## SavedRecipes (storage format)

```text
localStorage["recipe-keeper:recipes"] = JSON of
{ version: 1, recipes: Recipe[] }
```

- If the key is missing or can't be parsed, the list starts empty. Corrupt data
  is not deleted, so a future fix could still recover it.
- On load, each entry is checked with a type guard and entries that don't match
  `Recipe` are skipped.
- On save, the whole object is written back. If the write fails (out of space or
  storage disabled), the visitor sees a message and the in-memory list stays as
  it was before the change.
- The list is shown newest `savedAt` first (FR-012).

## ImportResult

What the `importRecipe` server action returns. See
[contracts/import-action.md](./contracts/import-action.md).

```text
{ ok: true,  recipe: RecipeDraft, guessed: boolean }
{ ok: false, reason: ImportFailureReason }

ImportFailureReason =
  "invalid-url"   // not an http(s) link, or not a safe public address
  | "unreachable" // network error, timeout, DNS failure, 404/5xx
  | "blocked"     // 401 / 403 / 429 from the site
  | "not-html"    // the link is an image, PDF, etc.
  | "too-large"   // page over 5 MB
  | "no-recipe"   // no structured recipe, and the text guess found nothing usable
```

`guessed` is true when the recipe came from the page-text guess (research
§12) rather than structured data. The review screen then asks the visitor to
check it. Each failure reason maps to one plain-language message, and every
failure points to the bookmark button, paste text and manual entry (FR-007).
The bookmark button and paste text produce the same
`{ recipe, guessed }` shape in the browser. An import attempt is never
stored.

## BookmarkPayload

Sent from the bookmark button to Recipe Keeper in the URL hash (research §13).
It never reaches the server. See
[contracts/bookmarklet.md](./contracts/bookmarklet.md).

| Field | Type | Rules |
|-------|------|-------|
| `v` | `1` | Format version. Anything else is rejected. |
| `url` | `string` | The page address. Used as `sourceUrl` if it is `http(s)`. |
| `jsonLd` | `string[]` | Raw JSON-LD block contents. Up to 20 blocks. |
| `title`, `image`, `description` | `string` | From `og:*` meta tags or `document.title`. May be empty. |
| `text` | `string` | Main page text, at most 60,000 characters. |

## Scaling (not stored)

- **Base servings**: The first number in `servings`, or null.
- **Factor**: Chosen servings ÷ base servings, or a multiplier of ½, 1, 2 or
  3 when the base is null.
- **Scaled line**: `scaleIngredient(line, factor)` (research §15). Only the
  display changes. The saved recipe never changes.
- **Ticked ingredients and steps**: React state that only lasts while the
  recipe is open (FR-023).

## Derived values (not stored)

- **Display times**: `formatMinutes(75)` returns `"1 hr 15 min"` (FR-005).
- **Duplicate key**: `normalizeSourceUrl(url)` (research §10). Compared against
  saved recipes' `sourceUrl`.
- **Search match**: A recipe matches when every word in the query, ignoring
  case, appears in its title or one of its ingredients (FR-016).
