---

description: "Task list for Recipe Keeper"
---

# Tasks: Recipe Keeper

**Input**: Design documents from `/specs/009-recipe-keeper/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Included for the pure logic in `lib/recipe-keeper/`, which plan.md
and research §11 call for (Pragmatic Testing). Components and the live fetch
are checked by hand with [quickstart.md](./quickstart.md).

**Organization**: Tasks are grouped by user story so each can be built and
checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: The user story the task belongs to (US1–US5)

## Path Conventions

This adds one app to the existing single Next.js project, using the
feature-folder layout: `app/recipe-keeper/`, `components/recipe-keeper/`,
`lib/recipe-keeper/` and `tests/lib/recipe-keeper/`. The only shared file it
touches is `lib/apps.ts`.

---

## Phase 1: Setup

**Purpose**: Register the app. No new tooling or dependencies.

- [X] T001 Create `lib/recipe-keeper/todos.ts` with the deferred scope from spec Assumptions and research. Each entry needs a size:
  - Cross-device sync (L)
  - AI parsing (M)
  - Phone share target (M)
  - Microdata support (S)
  - Grocery list (M)
  - Collections (S)
  - Unit conversion (S)
  - Export/backup (S)
  - DNS-rebinding hardening (S)
- [X] T002 Add the `recipe-keeper` entry to `lib/apps.ts`: name "Recipe Keeper", status `available`, icon 🍳, kind "Tool", a one-line description, and `todos` from T001.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Types, text cleaning, storage and the shared layout that every story uses.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 Define `RecipeDraft`, `Recipe`, `SavedRecipes`, `ImportFailureReason`, `ImportResult`, `DraftResult` and `BookmarkPayload` in `lib/recipe-keeper/types.ts`, per data-model.md.
- [X] T004 [P] In `lib/recipe-keeper/text.ts`, write the text helpers from research §12 and the "cleaned text" rules in contracts/recipe-extraction.md:
  - `decodeEntities`, `cleanText` and `htmlToLines`
  - `readMeta(html, property)` for `og:*` and `name=` tags
  - `readCanonical(html)` and `readTitle(html)`
- [X] T005 [P] Implement `parseIsoDuration` and `formatMinutes` in `lib/recipe-keeper/duration.ts`.
- [X] T006 [P] In `lib/recipe-keeper/library.ts`, implement `isValidDraft`, `emptyDraft`, `normalizeSourceUrl`, `findDuplicate`, `searchRecipes` and `sortNewestFirst`.
- [X] T007 [P] Implement `parseSavedRecipes(raw: string | null)` and the `isRecipe` type guard in `lib/recipe-keeper/storage.ts`, along with `loadRecipes()`/`saveRecipes()` wrappers around `localStorage` key `recipe-keeper:recipes` that return a success flag.
- [X] T008 [P] Tests in `tests/lib/recipe-keeper/text.test.ts`, `duration.test.ts`, `library.test.ts` and `storage.test.ts`.
- [X] T009 [P] Shared Tailwind class strings (primary/secondary/ghost buttons, chip, input, card) in `components/recipe-keeper/ui.ts`.
- [X] T010 `useRecipes()` hook in `components/recipe-keeper/useRecipes.ts`: load once, `save(draft, id?)`, `remove(id)`, and a `storageError` message (depends on T007).
- [X] T011 Write the standard layout in `components/recipe-keeper/RecipeView.tsx`. It contains:
  - the hero photo, hidden if it fails to load
  - the title, a source link chip, and time and servings chips
  - ingredients and steps, as tabs on phones and two columns on desktop
  - the note card

  Fields with no value are left out (FR-003/004/005/006).
- [X] T012 Create `components/recipe-keeper/RecipeForm.tsx`. It edits every `RecipeDraft` field: ingredients and steps as one-per-line textareas, times in minutes, and the note. It is used for review, manual entry and edit.
- [X] T013 Add the `dynamic(ssr:false)` loaders `LibraryLoader` and `RecipeDetailLoader` to `components/recipe-keeper/Loaders.tsx`.
- [X] T014 Create the server page shells:
  - `app/recipe-keeper/page.tsx`: PageHeader, LibraryLoader and TodoCards, with metadata.
  - `app/recipe-keeper/[id]/page.tsx`: RecipeDetailLoader.

**Checkpoint**: Types, storage and the shared layout exist, and both routes render.

---

## Phase 3: User Story 1 - Import a recipe from a link (Priority: P1) 🎯 MVP

**Goal**: Paste a link and get a reviewable recipe in the standard layout, from structured data or a marked guess from the page text.

**Independent Test**: Paste recipe links from several sites and check the title, ingredients and steps. A Wikipedia link gives a plain failure message that points to the alternatives.

- [X] T015 [P] [US1] URL safety in `lib/recipe-keeper/safeUrl.ts` (research §4):
  - `parseImportUrl`, `isBlockedHostname`, `isPublicAddress` and the IPv4/IPv6 range checks
- [X] T016 [P] [US1] Write `findRecipeJsonLd` and `normalizeRecipe` in `lib/recipe-keeper/extract.ts`, following contracts/recipe-extraction.md.
- [X] T017 [P] [US1] Write `parseRecipeText` in `lib/recipe-keeper/parseText.ts` (research §14). The page-text guess needs it.
- [X] T018 [US1] In `lib/recipe-keeper/importPage.ts`, write `draftFromHtml(html, finalUrl)`. It returns `DraftResult` or null, using structured data first and the text guess second, and works out the canonical `sourceUrl` (contracts/import-action.md steps 7–9).
- [X] T019 [US1] Write the server-only `fetchPage(url)` in `lib/recipe-keeper/fetchPage.ts`:
  - a DNS check through `node:dns/promises`
  - up to 3 manual redirects, each re-checked
  - a 10 s timeout, an HTML content-type check and a 5 MB streaming cap
  - honest headers
  - classified failures
- [X] T020 [US1] Add the `"use server"` `importRecipe(url)` action in `app/recipe-keeper/actions.ts`. It returns `ImportResult` and never throws.
- [X] T021 [P] [US1] Tests in `tests/lib/recipe-keeper/safeUrl.test.ts`, `extract.test.ts`, `parseText.test.ts` and `importPage.test.ts`.
- [X] T022 [US1] Build the Link tab of `components/recipe-keeper/AddRecipeSheet.tsx`, in a modal that becomes a bottom sheet on phones. It needs:
  - a paste field and an Import button with a loading state
  - plain failure messages for each reason, with links to the other tabs
  - a duplicate check before calling the server
- [X] T023 [US1] Add the review flow in `components/recipe-keeper/Library.tsx`: the imported draft opens in RecipeView, with an Edit toggle to RecipeForm, a "We guessed — check it" banner when `guessed`, and Save / Discard.

**Checkpoint**: A link import produces a reviewed recipe.

---

## Phase 4: User Story 2 - Save and come back to recipes (Priority: P1)

**Goal**: Saved recipes appear in a photo-card library and open on their own page, and they can be deleted.

**Independent Test**: Save 3 recipes, reload, open one at `/recipe-keeper/<id>`, delete it, and check the duplicate notice.

- [X] T024 [P] [US2] Photo card in `components/recipe-keeper/RecipeCard.tsx`: a square photo or 🍳 placeholder, the title clamped to 2 lines, and total time and source.
- [X] T025 [US2] Library grid in `components/recipe-keeper/Library.tsx`, with:
  - a header with count and Add recipe
  - a newest-first grid, 2 columns on phones up to 4 on desktop
  - an empty state
  - a "Saved in this browser only" note
  - a storage error message
  - Save writes through `useRecipes` and routes to the new recipe
- [X] T026 [US2] Write the single-recipe page in `components/recipe-keeper/RecipeDetail.tsx`. It needs:
  - a "not found in this browser" state
  - RecipeView
  - a ⋯ menu with Delete, which asks for confirmation and returns to the library

**Checkpoint**: The MVP works: import, save, return, open and delete.

---

## Phase 5: User Story 3 - Add a recipe when the link doesn't work (Priority: P2)

**Goal**: The bookmark button, paste text and type-it-in all produce a reviewable recipe.

**Independent Test**: Use the bookmark button on a recipe page, and paste a recipe with headings and a caption with none.

- [X] T027 [P] [US3] Bookmark helpers in `lib/recipe-keeper/bookmarklet.ts`: `bookmarkletSource` (a plain function), `buildBookmarklet(origin)`, `parseBookmarkPayload(hash)` and `draftFromBookmark(payload)` (contracts/bookmarklet.md).
- [X] T028 [P] [US3] Tests in `tests/lib/recipe-keeper/bookmarklet.test.ts`.
- [X] T029 [US3] Add the Paste text and Type it in tabs to `components/recipe-keeper/AddRecipeSheet.tsx`, plus a "Save from any site" card with the draggable bookmark link and how-to.
- [X] T030 [US3] In `components/recipe-keeper/Library.tsx`, handle `#import=` on load:
  - parse the payload and clear the hash
  - run the duplicate check
  - open review, or show the "couldn't read that page" message

**Checkpoint**: Every import path ends in the same review screen.

---

## Phase 6: User Story 4 - Cook from a recipe (Priority: P2)

**Goal**: Scaling, ticking items off, and cook mode.

**Independent Test**: Scale 4→8, tick ingredients, and step through cook mode.

- [X] T031 [P] [US4] Write `baseServings`, `scaleIngredient` and `formatAmount` in `lib/recipe-keeper/scale.ts` (research §15).
- [X] T032 [P] [US4] Tests in `tests/lib/recipe-keeper/scale.test.ts`.
- [X] T033 [US4] In `components/recipe-keeper/RecipeView.tsx`, add:
  - a servings stepper, or ½×/1×/2×/3× when the base servings is unknown
  - scaled ingredient lines
  - tickable ingredients and steps
  - a "Start cooking" button (FR-022/023)
- [X] T034 [US4] Build the full-screen cook mode in `components/recipe-keeper/CookMode.tsx`:
  - a progress bar and one large step at a time
  - previous/next buttons, arrow keys and Escape
  - an ingredients drawer
  - a wake lock that is released on exit or when the tab is hidden

**Checkpoint**: Cooking from a saved recipe works on a phone-sized screen.

---

## Phase 7: User Story 5 - Edit and find saved recipes (Priority: P3)

**Goal**: Edit any field and add a note, and search the library.

**Independent Test**: Edit an ingredient and a note, reload, and search by a title word and an ingredient word.

- [X] T035 [US5] Add Edit to the ⋯ menu in `components/recipe-keeper/RecipeDetail.tsx`. It opens RecipeForm, and saving keeps `id`/`savedAt` and bumps `updatedAt`.
- [X] T036 [US5] Add a search field over `searchRecipes` to `components/recipe-keeper/Library.tsx`, with a "No recipes match" state.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T037 [P] Add a Recipe Keeper entry to `docs/changelog.md`.
- [X] T038 Run `npm run lint && npm run typecheck && npm test && npm run build` and fix any failures.
- [X] T039 Run quickstart.md's manual checks against the local dev server as far as possible without a browser: the server action through a script, and routes returning 200. Record the results and anything left for a human check in this file's Implementation Notes.
- [X] T040 Mark plan.md and spec.md Status as Implemented.

---

## Dependencies & Execution Order

- **Setup (Phase 1)** → **Foundational (Phase 2)** → user stories.
- **US1 → US2**: The review's Save needs the library. Build them in order; together they're the MVP.
- **US3** needs `parseText.ts` (T017) and the review flow (T023).
- **US4** only needs RecipeView (T011) and RecipeDetail (T026).
- **US5** needs RecipeDetail (T026) and the library (T025).
- US3, US4 and US5 are independent of each other once US2 is done.

## Parallel Opportunities

- Phase 2: T004–T009 touch different files and can run together.
- US1: T015, T016 and T017 can run together, and T021 can follow them in parallel with T019.
- After US2: US3 (T027–T028), US4 (T031–T032) and US5 can run in parallel.

## Implementation Strategy

1. **MVP**: Phases 1–4. Paste a link, review, save, return and delete.
2. **Coverage**: Phase 5 (bookmark button and paste text) closes the gap with ReciMe on blocked sites.
3. **Kitchen**: Phase 6 (scaling, ticks, cook mode).
4. **Upkeep**: Phase 7 (edit and search), then Phase 8.

## Implementation Notes

Implemented 2026-12-05.

**Added beyond the plan**:
- `components/recipe-keeper/RecipePhoto.tsx`: a shared photo component with a
  🍳 placeholder when the source image is missing or fails to load.
- `tests/lib/recipe-keeper/ui.test.tsx`: a render test of the main screens.
  It was added because no browser was available to click through the
  interface during implementation (see below).
- Storage backs up unreadable saved data to `recipe-keeper:recipes:unreadable`
  before the next save can overwrite it (data-model.md).
- `useRecipes` re-reads storage before each save and listens for changes from
  other tabs. This keeps a tab opened by the bookmark button from overwriting
  a save made in another tab.
- Ingredient lines ending in ":" show as sub-headings and are never scaled.

**Verification (T038–T039)**:
- `npm run lint`, `typecheck`, `test` (302 tests) and `build` all pass.
- Through the running dev server's `importRecipe` action:
  - `localhost`, `127.0.0.1`, `[::1]`, `10.0.0.1`,
    `169.254.169.254` and `not a link` all return `invalid-url` without
    fetching anything.
  - Real pages from Allrecipes, Serious Eats, Budget Bytes and RecipeTin
    Eats all imported from structured data (`guessed=false`) with the correct
    title, servings, time, photo, full ingredient list and full step list.
- The UI render test covers:
  - scaling (4→8: "1 ½ cups" → "3 cups", "2-3" → "4-6", "to taste" left
    alone)
  - ticking items off, cook mode with the arrow keys and Escape
  - paste text → review → save
  - search
  - a bookmark-hash import, including clearing the hash
  - edit, delete, and the missing-recipe page

**Still needs a human check in a real browser** (quickstart.md):
- How it looks in light and dark mode, and at phone width.
- Dragging the bookmark button to the bookmarks bar and using it on a live
  recipe site, including one that blocks the link import.
- Cook mode's wake lock on a phone. It needs HTTPS, so it won't work over
  the local network address. Test it on the deployed site.
- The SC-001 run across 20 sites.

**Follow-up, 2026-12-05** (done; all checks pass, 360 tests):
- [X] T041 Ingredient emojis, later removed along with every other emoji in the
  app at the owner's request
- [X] T042 Smaller recipe photo beside the title in `components/recipe-keeper/RecipeView.tsx`
- [X] T043 Amounts beside each step, and "You'll need" in cook mode, from
  `lib/recipe-keeper/stepIngredients.ts`
- [X] T044 AI fallback (FR-025, research.md §17) in `lib/recipe-keeper/ai.ts`,
  used by `importRecipe` and the new `readRecipeText` action for Paste text and
  the bookmark button, with tests in `tests/lib/recipe-keeper/ai.test.ts`
- [X] T045 Notes section (FR-015) in `components/recipe-keeper/Notes.tsx`,
  editable in place on saved recipes and in review, shown in cook mode, and
  filled from the recipe's own tips by the AI fallback. The editor
  (`lib/recipe-keeper/notes.ts`) has headings, bold, italic, strikethrough,
  highlight, links, bulleted/numbered/checklist items, clear formatting,
  undo/redo, a preview and keyboard shortcuts. Notes are stored as plain text
  with Markdown-style markers; links are only ever http(s)
- [X] T046 Export and import (FR-026, research.md §18,
  contracts/backup-file.md) in `lib/recipe-keeper/backup.ts` and
  `components/recipe-keeper/Backup.tsx`, with UUID ids from
  `lib/recipe-keeper/ids.ts`
- [X] T047 Import durability: content matching, note preservation, deletion
  records, undo, clock clamping, verified export (contracts/backup-file.md)
- [X] T048 Folders and tags (FR-027 to FR-029, research.md §19): label logic in
  `lib/recipe-keeper/labels.ts`, storage in `lib/recipe-keeper/storage.ts`,
  backup support in `lib/recipe-keeper/backup.ts` (`importBackup`), and
  `components/recipe-keeper/Labels.tsx` for the library's folder row, tag
  filters, "Edit folders & tags" panel and the recipe page's picker. Tests in
  `tests/lib/recipe-keeper/labels.test.ts`, `backup.test.ts` and `ui.test.tsx`
- Not yet checked against the real API. That needs `ant auth login` and a
  caption pasted into the app.
