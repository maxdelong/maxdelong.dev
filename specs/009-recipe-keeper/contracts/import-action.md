# Contract: `importRecipe` server action

**File**: `app/recipe-keeper/actions.ts` (`"use server"`)

```ts
importRecipe(url: string): Promise<ImportResult>
```

`ImportResult` and `RecipeDraft` are defined in
[../data-model.md](../data-model.md).

## Behavior

1. Trim the input. If it has no scheme, add `https://`. Parse it as a URL. If it
   doesn't parse, or the scheme isn't `http`/`https`, or it has a username,
   password or non-default port, return `invalid-url`.
2. Check the host against the blocked names and resolved addresses in
   research §4. If it fails, return `invalid-url`.
3. Fetch with `redirect: "manual"`, `cache: "no-store"`, a 10-second timeout and
   the headers in research §5. On a 3xx response, send the `Location` back
   through steps 1–2 and follow it, at most 3 times. More redirects than that
   returns `unreachable`.
4. Status 401/403/429 returns `blocked`. Any other non-2xx status, a network
   error or a timeout returns `unreachable`.
5. A `Content-Type` other than `text/html` or `application/xhtml+xml` returns
   `not-html`.
6. Read the body as a stream and stop at 5 MB. Over the limit returns
   `too-large`.
7. Extract the first schema.org Recipe and normalize it
   ([recipe-extraction.md](./recipe-extraction.md)). If that works, the result
   has `guessed: false`.
8. Otherwise, make a guess from the page text (research §12): `htmlToLines`,
   then `parseRecipeText`, falling back to `og:description`. Use `og:title` or
   `<title>` for the title and `og:image` for the photo. If the guess has at
   least one ingredient and one step, the result has `guessed: true`.
   Otherwise return `no-recipe`.
9. Set `sourceUrl` to the recipe's own `url` or the page's
   `<link rel="canonical">` if either is an `http(s)` URL, otherwise the final
   URL after redirects. Return `{ ok: true, recipe, guessed }`.

## Guarantees

- The action never throws to the client. Every failure is one of the
  `ImportFailureReason` values.
- It never returns raw HTML or response headers.
- It stores nothing and logs nothing about the URL.
- It needs no environment variables or API keys. When Anthropic credentials are
  available, a page with no structured data is first read by AI (research.md §17).
  That result has `guessed: true` and `byAi: true`. If AI is unavailable, over its
  daily limit or finds nothing, the page-text guess from step 8 is used.

## `readRecipeText(input)`

Input: `{ text, description?, title?, url?, image? }`, from Paste text or from the
bookmark button when its page had no structured data. Returns a `DraftResult`
read by AI, or `null` when AI isn't available or found no recipe. The browser
then uses its own guess. It never throws.
