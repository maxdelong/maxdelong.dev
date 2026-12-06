# Contract: "Save to Recipe Keeper" bookmark button

**Files**: `lib/recipe-keeper/bookmarklet.ts` (builder + payload parser),
`components/recipe-keeper/AddRecipeSheet.tsx` (shows the draggable link)

```ts
buildBookmarklet(origin: string): string        // "javascript:…" href
parseBookmarkPayload(hash: string): BookmarkPayload | null
draftFromBookmark(payload: BookmarkPayload): { recipe: RecipeDraft; guessed: boolean } | null
```

## In the source page (bookmarklet code)

1. Read the `textContent` of up to 20 `script[type="application/ld+json"]`
   elements.
2. If none of them contains the text `Recipe`, also read `document.title`,
   the `content` of the `og:title`, `og:image` and `og:description` meta tags,
   and the `innerText` of `article`, `main` or `body` (whichever comes first),
   trimmed to 60,000 characters.
3. Open `origin + "/recipe-keeper#import=" + encodeURIComponent(JSON.stringify(payload))`
   in a new tab. If the browser blocks the new tab, navigate the current tab
   there instead.

The code uses only standard DOM APIs, defines no globals, and sends no
network requests of its own.

## In Recipe Keeper

1. On load, if `location.hash` starts with `#import=`, decode and `JSON.parse`
   it inside `try`. Any error → show "That page couldn't be read — try paste
   text".
2. Check the shape: `v === 1`, strings where strings are expected,
   `jsonLd` an array of strings. Truncate oversized fields instead of
   rejecting them.
3. Remove the hash with `history.replaceState`, so a reload doesn't
   re-import.
4. Try `findRecipeJsonLd` over the `jsonLd` blocks, then `normalizeRecipe`,
   giving `guessed: false`. If that finds nothing, use `parseRecipeText` on
   `description` + `text`, giving `guessed: true`, with `title` and `image` as
   fallbacks.
5. Run the duplicate check on `url`, then open the review screen.

## Guarantees

- The payload is only sent to the server when the page had no structured recipe.
  Then its text, description, title, URL and image go to `readRecipeText` for the
  AI fallback (import-action.md). Pages with structured data never leave the browser.
- Payload text is only ever displayed as plain text (FR-006).
- An image URL is kept only if it is `http(s)`.
