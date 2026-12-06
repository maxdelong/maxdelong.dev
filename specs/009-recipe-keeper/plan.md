# Implementation Plan: Recipe Keeper

**Branch**: `009-recipe-keeper` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/009-recipe-keeper/spec.md`

## Summary

A new app at `/recipe-keeper`. A visitor pastes a link. A server action
fetches the page safely and reads the schema.org `Recipe` JSON-LD that recipe
sites publish for search engines, then normalizes it into one typed recipe
shape. The visitor reviews it in the site's standard recipe layout and saves
it to their browser's `localStorage`, with no account (clarified FR-010).
Saved recipes are listed newest-first with search, and each one opens at
`/recipe-keeper/[id]` for viewing, editing and deleting. Pages with no
readable recipe fall back to manual entry using the same form. No new
dependencies, no database, no API keys.

**Follow-up (2026-12-05)**: Import coverage is layered so it gets close to
ReciMe without the server disguising itself (FR-021):
1. Structured data.
2. A best guess from the page text, marked for checking (research §12).
3. A "Save to Recipe Keeper" bookmark button that reads the page in the
   visitor's own browser and passes it in the URL hash, never to the server
   (research §13).
4. Paste text (§14).
5. Manual entry.

The interface follows ReciMe (§16): a photo-card library, an Add recipe
sheet with tabs, a hero recipe page with servings scaling (§15), tickable
ingredients and steps, and a cook mode that keeps the screen awake.

## Technical Context

**Language/Version**: TypeScript 6 (strict), on Node 24, the same as the
rest of the site.

**Primary Dependencies**: Next.js 16 (App Router, server actions), React 19,
Tailwind 4. None added. HTML scanning, entity decoding, durations and
address checks are small, tested functions (research §2, §4, §6).

**Storage**: The visitor's browser `localStorage`, key
`recipe-keeper:recipes`, versioned (research §7, data-model.md). Nothing is
stored on the server.

**Testing**: Vitest unit tests for the pure logic: extraction,
normalization, durations, URL safety, duplicate keys, search and storage
validation. No component tests and no live-network tests (research §11).

**Target Platform**: Web, on the same single Vercel deployment. The server
action runs in the Node runtime because it needs `node:dns` for the address
check.

**Project Type**: A new app inside the existing single Next.js project: two
routes, one server action, one registry entry.

**Performance Goals**: SC-002, from paste to formatted recipe in under 5
seconds on typical pages (one fetch, no extra calls). SC-006, instant
search over 100 recipes (an in-memory filter).

**Constraints**: The server must not fetch private or internal addresses
(research §4). Fetches stop after 10 seconds and 5 MB. Only extracted
recipe data is returned. Imported text is shown as plain text (FR-006). The
layout has to work at phone widths.

**Scale/Scope**: One visitor's recipe box in one browser, sized for
hundreds of recipes. Personal-site traffic.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluated against `.specify/memory/constitution.md` v2.0.0.

- **I. Simplicity & YAGNI**: PASS.
  - No database, accounts or new dependency.
  - JSON-LD only. Microdata, AI extraction, social media import,
    cross-device sync, scaling, grocery lists and collections all go on the
    to-do list instead of being built.
  - Two routes and one shared form, used for review, manual entry and edit.
- **II. Type Safety End-to-End**: PASS. JSON-LD arrives as `unknown` and is
  narrowed by type guards into one `RecipeDraft` type. That type flows from
  the server action to the components and storage unchanged. Stored data is
  re-validated on load instead of being cast. No `any`.
- **III. App Isolation**: PASS. Code lives in `app/recipe-keeper/`,
  `components/recipe-keeper/` and `lib/recipe-keeper/`. The only shared touch
  point is the `lib/apps.ts` registry entry. It reuses the shared
  `PageHeader` and `TodoCards` components, and imports nothing from other
  apps.
- **IV. Pragmatic Testing**: PASS. Tests cover what breaks imports and what
  protects the server: extraction, normalization and URL safety. Components
  and the live fetch are checked by hand with the quickstart.
- **V. Always Deployable**: PASS. The work lands with lint, typecheck, test
  and build green (the CI steps). The app is new, so nothing existing
  changes behavior. Supabase stays unused, consistent with the Technology
  Constraints section ("when a feature needs persistence"). Browser storage
  is enough for the clarified FR-010.

**Post-Phase 1 re-check**: The design added no dependencies, server-side
storage or extra routes. The one new security surface, fetching a
visitor-supplied URL from the server, is limited by research §4 and the
import-action contract. The follow-up scope adds:
- the bookmark button, which uses the URL hash and touches no server;
- paste text and scaling, which are pure functions;
- cook mode.

All of these are justified by the follow-up request, and none adds a
dependency. All gates still hold.

## Project Structure

### Documentation (this feature)

```text
specs/009-recipe-keeper/
├── spec.md
├── plan.md                         # This file
├── research.md                     # Phase 0
├── data-model.md                   # Phase 1
├── quickstart.md                   # Phase 1
├── contracts/
│   ├── import-action.md            # importRecipe server action
│   └── recipe-extraction.md        # schema.org → RecipeDraft rules
├── checklists/requirements.md
└── tasks.md                        # Phase 2 (/speckit-tasks, not created yet)
```

### Source Code (repository root)

```text
lib/
├── apps.ts                         # + recipe-keeper entry (available, "Tool")
└── recipe-keeper/
    ├── types.ts                    # RecipeDraft, Recipe, SavedRecipes, ImportResult
    ├── text.ts                     # cleanText, decodeEntities, htmlToLines, meta/canonical readers
    ├── extract.ts                  # findRecipeJsonLd, normalizeRecipe
    ├── parseText.ts                # parseRecipeText (paste text + page-text guess)
    ├── duration.ts                 # parseIsoDuration, formatMinutes
    ├── scale.ts                    # baseServings, scaleIngredient, formatAmount
    ├── safeUrl.ts                  # parseImportUrl, isBlockedHostname, isPublicAddress
    ├── fetchPage.ts                # server-only: DNS check, manual redirects, timeout, 5 MB cap
    ├── importPage.ts               # html → { recipe, guessed } | no-recipe (pure)
    ├── bookmarklet.ts              # buildBookmarklet, parseBookmarkPayload, draftFromBookmark
    ├── library.ts                  # normalizeSourceUrl, findDuplicate, searchRecipes, sortNewestFirst
    ├── storage.ts                  # loadRecipes / saveRecipes with shape validation
    └── todos.ts                    # deferred scope (sync, AI parsing, share target, grocery list…)

app/recipe-keeper/
├── page.tsx                        # Shell: PageHeader + LibraryLoader + TodoCards
├── actions.ts                      # "use server" importRecipe(url) → ImportResult
└── [id]/
    └── page.tsx                    # Shell: RecipeDetailLoader

components/recipe-keeper/
├── Loaders.tsx                     # dynamic(ssr: false) loaders for both pages
├── useRecipes.ts                   # load/save hook over storage.ts
├── Library.tsx                     # Header, search, card grid, bookmark-hash import, review flow
├── RecipeCard.tsx                  # Photo card for the grid
├── RecipePhoto.tsx                 # Source photo with a plain placeholder on missing/failed images
├── AddRecipeSheet.tsx              # Modal: Link / Paste text / Type it in + bookmark button
├── RecipeView.tsx                  # The one standard layout: hero, chips, scaling, ticks (FR-003/022/023)
├── RecipeForm.tsx                  # Edit fields, used for review, manual entry and edit
├── CookMode.tsx                    # Full-screen step-by-step with wake lock (FR-024)
├── RecipeDetail.tsx                # View / edit / delete-with-confirm for one saved recipe
└── ui.ts                           # Shared button/chip class strings

tests/lib/recipe-keeper/
├── extract.test.ts                 # HTML fixtures: @graph, arrays, HowToSection, entities, broken JSON
├── text.test.ts                    # htmlToLines, entities, meta readers
├── parseText.test.ts               # headings, no headings, captions, servings
├── importPage.test.ts              # structured vs guessed vs no-recipe; canonical URL
├── duration.test.ts
├── scale.test.ts                   # fractions, ranges, unicode, "to taste", formatting
├── safeUrl.test.ts                 # schemes, ports, localhost, private/metadata IPv4 + IPv6
├── bookmarklet.test.ts             # payload round trip, bad payloads, fallbacks
├── library.test.ts                 # duplicate keys, search, ordering
├── storage.test.ts                 # missing/corrupt/partially invalid data
└── ui.test.tsx                     # render test of the main screens (added during implementation)
```

**Structure Decision**: Same single Next.js project and feature-folder
layout as earlier apps (constitution III). The server-only fetch is kept in
`lib/recipe-keeper/fetchPage.ts`, apart from the pure functions, so that
`safeUrl.ts` and `extract.ts` can be tested without a network. Also
register the app in `lib/apps.ts` and add a line to `docs/changelog.md`.

## Complexity Tracking

No constitution violations to justify. Table omitted.

## Status & Next Step

**Current state**: Implemented. See [tasks.md](./tasks.md) for verification
details and what still needs a check in a real browser.

**Next step**: Run the manual checks in [quickstart.md](./quickstart.md) in a
browser, then deploy.
