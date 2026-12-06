# Contract: schema.org Recipe → RecipeDraft

**File**: `lib/recipe-keeper/extract.ts` (pure functions, no I/O)

```ts
findRecipeJsonLd(html: string): Record<string, unknown> | null
normalizeRecipe(node: Record<string, unknown>, pageUrl: string): RecipeDraft | null
```

## Finding the recipe node

- Scan every `<script type="application/ld+json">` block. The `type` attribute
  is matched without regard to case, quoting or extra attributes.
- `JSON.parse` each block's contents. Skip blocks that fail to parse.
- Search each parsed value depth-first. Arrays are searched in order, and an
  object's `@graph` array is searched too.
- Return the first object whose `@type` is `"Recipe"` or is an array containing
  `"Recipe"`. Comparison ignores the `schema:` / `http://schema.org/` prefixes.

## Field mapping

| RecipeDraft | schema.org source | Rule |
|-------------|-------------------|------|
| `title` | `name`, otherwise `headline` | Cleaned text (below). |
| `imageUrl` | `image` | A string, the first string in an array, or `.url` of an `ImageObject` (or the first one in an array). Resolved against `pageUrl`. Kept only if `http(s)`. |
| `servings` | `recipeYield` | A number `n` becomes `"n servings"`. A string is cleaned text. In an array, prefer the longest string entry (often "4 servings" over "4"). |
| `prepMinutes` | `prepTime` | ISO 8601 duration → whole minutes. 0 or unparseable → null. |
| `cookMinutes` | `cookTime` | Same rule. |
| `totalMinutes` | `totalTime` | Same rule. Falls back to prep + cook when both exist. |
| `ingredients` | `recipeIngredient`, otherwise `ingredients` | Each string is cleaned, and empty entries are dropped. A single string is split on newlines. |
| `steps` | `recipeInstructions` | See below. |
| `sourceUrl` | `url`, then the page's canonical link, then the final fetched URL | Set by the action, step 8. |
| `sourceName` | `publisher.name`, otherwise `author.name` if it's an `Organization`, otherwise hostname without `www.` | Cleaned text. |
| `note` | — | Always `""` on import. |

## Instructions

Flatten `recipeInstructions` into an ordered `string[]`:

- **String**: Split on newlines. If there's only one line, split on numbered
  markers such as `1.` or `2)`. Clean each piece.
- **Array**: Process each item in order.
  - A string is cleaned.
  - A `HowToStep` contributes its `text`, or its `name` if there's no `text`.
  - A `HowToSection` contributes its `itemListElement` items, processed the
    same way. The section name is not added as a step in v1.
- Drop empty steps, and drop a step identical to the one right before it.

## Cleaned text

1. If the value isn't a string, ignore it.
2. Strip HTML tags.
3. Decode numeric entities (`&#39;`, `&#x27;`) and named ones: `amp`, `lt`,
   `gt`, `quot`, `apos`, `nbsp`, `frac12`, `frac14`, `frac34`, `deg`,
   `ndash`, `mdash`, `hellip`, `rsquo`, `lsquo`, `rdquo`, `ldquo`.
4. Collapse runs of whitespace to one space, and trim.

## Durations

`parseIsoDuration("PT1H15M")` returns `75`. It accepts `P[nD]T[nH][nM][nS]`,
with fractional values rounded up to the next minute. Anything else returns
null.

`formatMinutes(75)` returns `"1 hr 15 min"`. Other examples: `45` → `"45 min"`,
`60` → `"1 hr"`, `1500` → `"25 hr"` (no days in v1).
