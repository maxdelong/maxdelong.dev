# Research: Recipe Keeper

Decisions made while planning [spec.md](./spec.md). Each one lists what was
chosen, why, and what else was considered.

## 1. How to find the recipe on a page

**Decision**: Read only the schema.org `Recipe` data that recipe sites embed in
`<script type="application/ld+json">` blocks. Look through every such block,
including arrays and `@graph` wrappers, and take the first object whose `@type`
is or includes `"Recipe"`.

**Rationale**: Recipe sites publish this JSON-LD so search engines can show
recipe cards. It's already structured into the fields the spec's layout needs
(FR-003), so extraction is reading data rather than guessing at page layout.
WordPress recipe plugins (WP Recipe Maker, Tasty Recipes), which run most food
blogs, and the large recipe sites all output it. Pages without it go to manual
entry, which the spec already requires (FR-007).

**Alternatives considered**:
- *Microdata (`itemprop="recipeIngredient"` attributes)*: An older format that a
  few sites still use. Reading it needs a real HTML parser. Left on the to-do
  list until a real site the owner cares about needs it.
- *Guessing from page layout, or an AI model*: Works on more pages, but it's
  slower, less predictable, and the AI option costs money per import. To-do list.
- *A hosted recipe-scraping API*: Adds an API key, a cost, and a third party that
  sees every link. Not needed for the sites that publish JSON-LD.

## 2. Reading the HTML without a new dependency

**Decision**: Find the JSON-LD blocks with a small, tested scan over the HTML
text for `<script` tags whose `type` is `application/ld+json`, then `JSON.parse`
each block's contents. No HTML parser package.

**Rationale**: Script contents are raw text in HTML, so no tag nesting or
entity rules apply inside them. That makes a regex-style scan reliable here,
and it keeps the app dependency-free (constitution I). Blocks that fail to
parse are skipped, not fatal.

**Alternatives considered**: `cheerio` or `node-html-parser`. A proper parser
would also unlock microdata, but nothing in scope needs one yet.

## 3. Where the page is fetched

**Decision**: A Next.js server action, `importRecipe(url)`, fetches the page,
extracts the recipe, and returns a small typed result. It never returns raw
HTML and stores nothing.

**Rationale**: Browsers can't read other sites' pages directly (cross-origin
rules), so the fetch has to happen on the server. A server action matches how
the Dota Tracker already calls out to OpenDota (`app/dota-tracker/actions.ts`)
and needs no API route. Returning only the extracted recipe means the action
can't be used as a general-purpose proxy to read arbitrary pages.

**Alternatives considered**: An API route under `app/api/` does the same job
with more boilerplate. A public CORS proxy sends every link through a third
party.

## 4. Keeping a user-supplied URL safe to fetch

**Decision**: Before fetching, and again on every redirect:
- Allow only `http:` and `https:` URLs on the default ports, with no
  username or password in the URL.
- Reject `localhost` and hostnames ending in `.local` or `.internal`.
- Resolve the hostname and reject it if any address is loopback, private,
  link-local (including the `169.254.169.254` cloud metadata address),
  carrier-grade NAT, multicast, or unspecified, for both IPv4 and IPv6.
- Follow at most 3 redirects manually (`redirect: "manual"`) so each new
  location goes through the same checks.
- Give up after 10 seconds and stop reading after 5 MB.
- Accept only HTML responses (`text/html` or `application/xhtml+xml`).

**Rationale**: Letting the server fetch any URL a visitor types is the classic
server-side request forgery (SSRF) risk. These checks stop the server being
pointed at itself or private networks. The address check, the redirect
handling, and the size and time limits are pure or nearly pure functions, so
they can be unit tested.

**Accepted risk**: The hostname could resolve to a different address between
the check and the fetch (DNS rebinding). Closing that gap means connecting by
IP address with a custom agent, which is too much for this app given that
only the extracted recipe is returned. Noted in the to-do list.

## 5. Sites that block automated requests

**Decision**: Send an honest User-Agent that names the site
(`Mozilla/5.0 (compatible; maxdelong.dev Recipe Keeper)`), plus normal `Accept`
and `Accept-Language` headers. Treat 401, 403 and 429 responses as "blocked",
and point the visitor to the bookmark button (§13), paste text (§14) and
manual entry (FR-007, FR-021).

**Rationale**: Some recipe sites sit behind bot protection and will refuse
server requests whatever headers are sent. Pretending to be a browser is
fragile and dishonest, and FR-021 rules it out. The bookmark button gets the
same coverage legitimately, because the visitor's own browser is already
allowed to view the page.

**How ReciMe gets its coverage**: ReciMe imports mostly through phone share
sheets and a browser extension, which see the page as the user's own browser
does, plus AI parsing of captions and page text. The bookmark button is the
web equivalent of the browser extension. AI parsing was added later as a
fallback (§17).

## 6. Turning schema.org fields into the standard layout

**Decision**: A pure `normalizeRecipe(jsonLd)` function maps the loosely typed
JSON-LD into one typed `RecipeDraft` ([data-model.md](./data-model.md)). See
[contracts/recipe-extraction.md](./contracts/recipe-extraction.md) for the
field-by-field rules. The main points:
- **Text**: Strip HTML tags, decode HTML entities (numeric plus the common
  named ones), collapse whitespace, and drop empty lines. Displaying the
  result through React escapes it again, so nothing from the source can run
  (FR-006).
- **Instructions**: Accept a string, an array of strings, `HowToStep`
  objects, or `HowToSection` objects containing steps. Flatten them into one
  ordered list of step strings.
- **Times**: Parse ISO 8601 durations (`PT1H15M`) into minutes and show them as
  "1 hr 15 min" (FR-005). Drop durations that are zero or can't be parsed.
- **Image**: Accept a string, an array, or an `ImageObject`. Keep the first
  `http(s)` URL.
- **Yield**: Accept a number, a string, or an array. Keep the most readable
  text, e.g. "4 servings".
- **Required**: A title and at least one ingredient or one step. Anything less
  counts as "no recipe found".

**Rationale**: This is where imports go wrong, so it's the part with the most
tests, using HTML fixtures shaped like real recipe sites (constitution IV).

## 7. Saving in the browser

**Decision**: `localStorage` under one key, `recipe-keeper:recipes`, holding a
versioned JSON object `{ version: 1, recipes: Recipe[] }`. Loading checks the
shape and skips any recipe that doesn't match the type, so bad data can't
crash the page. If the browser refuses to save (out of space or storage
disabled), the visitor sees a plain message.

**Rationale**: This matches the clarified FR-010 and how Lunch Roulette and
Daily Fetch already keep data. A recipe is about 2–10 KB, so the usual 5 MB
limit holds hundreds of recipes, well above SC-006's 100. The version number
gives a future cross-device sync something to migrate from.

**Alternatives considered**: IndexedDB has more room but a much clunkier API,
and the space isn't needed at this size.

## 8. Recipe photos

**Decision**: Show the source site's photo with a plain `<img>` tag pointing at
its original URL, with `referrerPolicy="no-referrer"` and `loading="lazy"`. If
the image fails to load, hide it. The layout already handles recipes with no
photo (FR-004). Turn off the `@next/next/no-img-element` lint rule on that one
line, with a comment saying why.

**Rationale**: `next/image` would need every recipe site allow-listed, or
every host allowed, which would make the site an open image-resizing proxy.
Copying the image into browser storage would use up the storage limit fast.

## 9. Pages and navigation

**Decision**:
- `/recipe-keeper`: the paste-a-link box, the review step, manual entry, and
  the saved list with search.
- `/recipe-keeper/[id]`: one saved recipe, with edit and delete.

Both pages are server-rendered shells that load a browser-only component,
the same pattern as `LunchRouletteLoader`, because the data only exists in
the visitor's browser.

**Rationale**: Each recipe gets its own URL, so the back button and
bookmarks work in the same browser. Review, manual entry and edit share one
recipe form component.

## 10. Duplicates

**Decision**: Compare normalized source URLs. Lowercase the host, drop
`www.`, the `#fragment`, any `utm_*` tracking parameters, and a trailing
slash. The check runs in the browser before calling the server, so a
duplicate (FR-014) gets an instant "already saved" with a link to the saved
copy. After an import it runs again against the page's canonical URL in case
a redirect changed the address.

## 12. Best guess from page text

**Decision**: When a page loads but has no JSON-LD Recipe, convert its HTML to
plain lines with `htmlToLines`:
- Drop `script`, `style`, `noscript`, `svg`, `nav`, `header`, `footer`,
  `aside`, `form` and comments.
- Prefer the contents of `<article>` or `<main>` when present.
- Turn block-level closing tags and `<br>` into line breaks, and `<li>` into
  `- ` bullets.
- Strip the remaining tags and decode entities.

Then run the same text parser as paste text (§14). Also try the page's
`og:description` (where social pages often put the caption) when the body
yields nothing. A result is accepted only with at least one ingredient and
one step, and it comes back marked `guessed: true` so the review screen asks
the visitor to check it (FR-018). The title falls back to `og:title`, then
`<title>`, and the photo to `og:image`.

**Rationale**: This catches recipe blogs that never added structured data,
with no new dependency, and reuses the paste-text parser so there's one
heuristic to tune.

## 13. "Save to Recipe Keeper" bookmark button (bookmarklet)

**Decision**: The Add recipe sheet shows a draggable link whose `href` is a
`javascript:` bookmarklet, built at runtime from `window.location.origin` so
it works on both localhost and the live site. When clicked on any page, it:
1. Collects the text of every `script[type="application/ld+json"]` on the
   page.
2. If none contains a Recipe, collects `document.title`, the `og:title`,
   `og:image` and `og:description` meta values, and the `innerText` of
   `article`, `main` or `body`, trimmed to 60,000 characters.
3. Opens `<origin>/recipe-keeper#import=<payload>`, where the payload is a
   URL-encoded JSON object `{ v: 1, url, jsonLd: string[], title, image,
   description, text }`. The page's address and content travel in the hash,
   which browsers never send to the server (FR-019).

Recipe Keeper reads the hash on load, clears it from the address bar, checks
the payload's shape, and runs the same `findRecipeJsonLd` / `normalizeRecipe`
/ text-parser code in the browser. The bookmarklet source is a small
readable function in `lib/recipe-keeper/bookmarklet.ts`, turned into a
string with `Function.prototype.toString`, with a unit test that the payload
parser accepts what it produces.

**Rationale**: This is the web version of ReciMe's browser extension and
share sheet. It works on bot-protected sites, needs no install beyond one
drag, and keeps the page content out of the site's server entirely.
Everything in the payload is treated as untrusted and goes through the same
plain-text cleaning as server imports (FR-006).

**Limitations**: Some sites' Content Security Policy blocks bookmarklets. On
those, paste text still works. Installing bookmarklets on phones is fiddly,
so a phone share target is on the to-do list (spec Assumptions).

## 14. Paste-text parser

**Decision**: A pure `parseRecipeText(text)` returns a `RecipeDraft`.
- **Sections**: Lines that match an ingredients heading (`ingredients`, `you'll
  need`, `what you need`) or a steps heading (`instructions`, `directions`,
  `method`, `steps`, `preparation`, `how to make it`) split the text into
  sections, ignoring case, trailing colons and markdown `#`/`*`. Lines before
  the first heading are the title candidate and intro.
- **No headings**: Bullet or quantity-led lines (`- `, `•`, `*`, or starting
  with a number, a fraction or a unicode fraction) are ingredients. Numbered
  lines (`1.`, `2)`, `Step 3`) and other sentences longer than 60 characters
  are steps.
- **Cleaning**: Strip bullets and step numbers, hashtags-only lines, and empty
  lines.
- **Title**: The first short (≤ 80 characters) non-heading line, or "Untitled
  recipe".
- **Servings**: Matched from lines like `Serves 4`, `Servings: 4` or
  `Makes 12`.
- **Errors**: It never throws. Pasted text always comes back as a draft for the
  visitor to fix (Story 3, scenario 4).

## 15. Scaling ingredient amounts

**Decision**: A pure `scaleIngredient(line, factor)`. It reads a leading
amount and multiplies it:
- Integers, decimals, `1/2`, mixed `1 1/2`, unicode fractions (`½ ¼ ¾ ⅓ ⅔ ⅛ ⅜
  ⅝ ⅞ ⅕`), and those directly before a word (`2cups`).
- Ranges such as `2-3` or `2 to 3` scale both ends.

Results are formatted as kitchen fractions (nearest of ⅛, ¼, ⅓, ½, ⅔, ¾ within
0.04, written `1 ½`), otherwise rounded to at most 2 decimals. Lines without a
leading amount are returned unchanged (SC-007). The base servings is the first
number in `servings`. Without one, the UI offers ½×, 1×, 2× and 3×
(FR-022). Unit conversion is out of scope.

## 16. ReciMe-style interface

**Decision**: Phone-first, built with the site's existing Tailwind tokens
(`panel`, `line`, `accent`, …), so it fits both themes.
- **Library**: A "Recipes" header with count, a search field, an "Add recipe"
  button, and a two-column (phone) to four-column (desktop) grid of cards with
  square rounded photos. Cards without a photo get a soft placeholder. The app uses no emojis.
  Total time and source are shown under the title.
- **Add recipe sheet**: A modal dialog (a bottom sheet on phones) with tabs:
  Link, Paste text, Type it in. Below them is a "Save from any site" card with
  the draggable bookmark button and a one-line how-to.
- **Review**: The draft opens in the standard layout with an editable form,
  and Save / Discard. Guessed imports show a "We guessed — check it" banner.
- **Recipe page**: A wide hero photo, then the title, a source link chip, and
  chips for total, prep and cook time and servings. A servings stepper or
  multiplier sits next to the ingredients. On phones the ingredients and steps
  are in tabs; on desktop they're two columns. Ingredients and steps can be
  ticked. There's a note card, a "Start cooking" button, and a ⋯ menu with
  Edit and Delete.
- **Cook mode**: A full-screen overlay showing "Step 3 of 9" with a progress
  bar and the step in large text. Previous/Next buttons and arrow-key support,
  an Ingredients drawer toggle, and an exit button. It uses
  `navigator.wakeLock` when available and releases it on exit or when the tab
  is hidden.

## 17. AI fallback (added 2026-12-05)

**Decision**: When there's no structured data, a server action sends the page
text (or pasted text, or the bookmark button's capture) to Claude Haiku 5.5
(`claude-haiku-5-5`) with a structured-output schema matching the recipe
fields. The code is in `lib/recipe-keeper/ai.ts`.
- **Model**: Haiku 5.5 is $0.10 per million input tokens and $0.50 per million
  output tokens for prompts under 100,000 tokens. That's about 0.1¢ per import.
  This is plain extraction, and Haiku 5.5 is strong at it. Opus 5.5 ($4 / $20)
  would cost about 40 times more for little gain. Effort is `low`, and
  structured outputs guarantee the JSON shape.
- **Limits**: Text over 24,000 characters is cut, and the prompt says so. Each
  answer can use at most 8,000 tokens, including thinking. A daily limit of
  250,000 tokens (`DAILY_TOKEN_LIMIT`) holds an estimate before each call and
  then swaps it for the real count. At most that's about 30 imports and 5¢ a
  day. The count is kept in server memory, so it resets on restart and isn't
  shared between serverless instances. A shared count is needed before
  production use; it's on the to-do list.
- **Credentials**: The SDK's default client reads `ANTHROPIC_API_KEY` or a
  local `ant auth login` sign-in. With neither, the call fails, the action
  falls back to the page-text guess, and the server logs a warning.
- **Safety**: The page text is wrapped in `<page>` tags, and the system prompt
  tells the model to ignore instructions inside it. The output is only recipe
  fields, which the visitor reviews before saving. A refusal or a cut-off answer
  counts as no recipe.

**Alternatives considered**:
- *AI for every import*: costs money and adds seconds on the many sites that
  already have exact structured data.
- *Opus 5.5*: more capable than this job needs, at about 40 times the price.

## 18. Export, import and the future database (added 2026-12-05)

**Decision**: A versioned JSON backup file ([contracts/backup-file.md](./contracts/backup-file.md))
holding each `Recipe` exactly as saved. Import merges and never deletes; the newest
`updatedAt` wins. It's downloaded with a `Blob` and an `<a download>` link, and
read with a file input and `File.text()`.

**Why this format**:
- **JSON, not CSV or a recipe-standard format.** Ingredients, steps and notes are
  lists and multi-line text, which CSV handles badly. schema.org `Recipe` JSON-LD
  can't hold the app's own fields (`id`, timestamps, notes) without extensions. A
  plain dump of the app's own type loses nothing and is trivial to validate with
  the storage type guard.
- **One file for everything.** That's simplest to keep safe in a cloud drive and
  to move between browsers. Photos stay as links, so files stay small.
- **Download link, not the File System Access API.** `showSaveFilePicker` only
  works in Chromium. `<a download>` works in every current browser, including
  iOS Safari, which saves to Files.

**Designed for the database later (Supabase/Postgres)**:
- **Ids:** they are version 4 UUIDs, usable as a `uuid` primary key. The
  fallback id generator for insecure contexts used to make 32 hex characters
  without dashes. It now makes real UUIDs (`lib/recipe-keeper/ids.ts`). Old ids
  convert to the same UUID every time, on load and on import.
- **Timestamps:** ISO 8601 UTC, ready for `timestamptz`. `savedAt` maps to
  `created_at`, and `updatedAt` to `updated_at`.
- **Column mapping:** one `recipes` table. Use `ingredients`/`steps` as `text[]`
  (or `jsonb`), `note` as `text` (Markdown-style), the minute fields as `integer`
  and the rest as `text`. Add `user_id` (or `household_id`) with row-level
  security when sign-in exists.
- **First sync:** sending this file's `recipes` to the server, and upserting with
  the same rule `mergeRecipes` uses (match by id, newest `updated_at` wins). That
  gives a family's existing browser recipes a path into the database. The
  validation in `readBackup`/`cleanRecipe` is pure and can run on the server as is.
- **Deletes:** a backup has no record of deleted recipes, which is why import
  never deletes. Two-way sync will need a `deleted_at` tombstone column. Add it
  then, without changing this format: it's an optional field.

**Pitfalls handled** (all covered by tests in `tests/lib/recipe-keeper/backup.test.ts`):
- *Re-importing piles up duplicates*: matching by id, then link, then content.
  Merged copies take the newer timestamp, so importing again is a no-op.
  Unreadable ids get content-based ids instead of random ones.
- *An old backup overwrites newer notes*: older copies never replace newer ones.
  A newer copy from another device keeps the local note text it lacks.
- *Deleted recipes come back*: local deletion records, with an explicit "add back".
- *Wrong device clocks*: timestamps more than 5 minutes in the future are clamped.
- *A bad import*: a snapshot allows undo, refused if anything changed since.
- *Stale or broken exports*: export reads storage fresh and verifies the file
  reads back before downloading.
- *File quirks*: byte-order marks, same-day file names, and Safari revoking the
  download link too early.

**Known limit**: when two devices both edit a note, the newer copy's note is kept
whole and the other's extra text is added under "From another copy". So text
deliberately deleted on one device can reappear there. That's on purpose: losing
a note is worse than tidying one. True per-field merging needs a sync server with
edit history.

**Alternatives considered**:
- *Replace everything on import*: simpler, but one wrong file wipes recipes.
- *Ask per conflict*: more control than a family recipe box needs; newest-wins
  matches how a later sync will behave.
- *ZIP with photos*: much larger files, and photo rights belong to the sites.

## 19. Folders and tags (added 2026-12-05)

**Decision**: Folders and tags are both lists of `{ id, name, updatedAt }` labels kept
under their own storage key. Recipes refer to them by id (`folderIds`,
`tagIds`), and a recipe can be in several folders. The starting folders and
tags get ids made from their names. See data-model.md.

**Why**:
- **Ids, not names, on recipes.** Renaming a folder changes one entry instead of
  every recipe, and the data maps directly onto tables later.
- **Several folders per recipe.** A dish can be "Dinner" and "Favorites" at once,
  as in ReciMe's collections. Folders and tags then differ only in how they're
  shown: folders as the library's top row, tags as filter chips and on the recipe.
- **Same ids in every browser for the starting labels.** Backups from two
  devices line up without relying on names, and an unchanged browser doesn't need
  to save its labels at all.
- **Different jobs, different controls.** Folders are where a recipe is kept:
  the library's top row, and a "Save to folder" checklist on the recipe.
  Tags say what a recipe is: chips on the recipe and its card that open the
  library filtered to that tag, filter chips in the library, and suggestions
  when a tag's name appears in the title or ingredients.
- **Only tags in use appear as filters.** Nineteen starting tags would crowd the
  library; the full list is in the recipe's picker and in "Edit folders & tags".

**Backups**: the file gains optional `folders` and `tags` lists, so it stays
version 1 and older files still read. Import matches a label by id, then by name,
adds the rest, skips ones deleted here, and points the file's recipes at the ids
used here. A label renamed more recently in the file takes the new name, the same
newest-wins rule as recipes. When a newer copy of a recipe comes in, it keeps the folders and tags
the saved copy has as well, as with notes. Undo also restores the labels.

**Database later**: `folders` and `tags` tables (`id uuid`, `user_id`, `name`,
`updated_at`, unique on `(user_id, lower(name))`, `deleted_at`), and `recipe_folders` /
`recipe_tags` join tables. Upload maps the same way import does.

**Alternatives considered**:
- *One folder per recipe*: simpler, but forces a choice between "Dinner" and
  "Favorites".
- *Free-text tags typed onto recipes*: no list to keep tidy, but spelling
  variants pile up and renaming means editing every recipe.
- *Only tags, with folders as saved filters*: fewer concepts, but people expect
  to drop a recipe into a folder.

## 11. Testing

**Decision**: Vitest unit tests for the pure logic:
- JSON-LD block extraction and Recipe lookup (arrays, `@graph`, multiple
  types, broken JSON)
- Normalization of every field
- Duration parsing and formatting
- URL safety checks, including private and metadata addresses
- Duplicate URL normalization
- Search matching
- Storage load/validation
- HTML-to-lines conversion and the paste-text parser
- Ingredient scaling and fraction formatting
- Bookmark payload parsing

The fetch itself and the React components are not unit tested, the same
choice as earlier features (constitution IV). SC-001 is checked by hand with
the link list in [quickstart.md](./quickstart.md).
