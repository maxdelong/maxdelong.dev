# Feature Specification: Recipe Keeper

**Feature Branch**: `009-recipe-keeper`

**Created**: 2026-12-05

**Status**: Implemented

**Input**: User description: "Recipe keeper app on maxdelong.dev, inspired by ReciMe. Users can import recipes easily from recipe websites by pasting a URL; the app extracts the recipe and normalizes it into a standard, consistent, easy-to-read layout (title, image, servings, times, ingredients, steps, source link). Imported recipes are saved on the site so users can come back later and find them again. Importing should be fast and low-friction."

**Follow-up input (2026-12-05)**: "Think of ways around this site import issue, ReciMe
seems to be able to do most. Make the UI experience similar to what you can find on it."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Import a recipe from a link (Priority: P1)

A visitor finds a recipe on a cooking website, copies the page's link, opens "Add
recipe", and pastes it. Within a few seconds they see the recipe in Recipe Keeper's
own clean layout: photo, title, source, time and servings, ingredients, and numbered
steps. No ads, life stories, or pop-ups from the source site.

**Why this priority**: This is the core value. Even without saving, turning a
cluttered recipe page into a clean, consistent card is useful on its own.

**Independent Test**: Paste links from several popular recipe sites and confirm each
one shows up in the standard layout with the right title, ingredients and steps.

**Acceptance Scenarios**:

1. **Given** a link to a recipe page that publishes its recipe details in the
   standard structured format, **When** the visitor pastes it and submits, **Then**
   the recipe appears for review in the standard layout with title, ingredients,
   steps and source, plus photo, servings and times when the source has them.
2. **Given** a link to a page that has a recipe but no structured recipe data,
   **When** the visitor submits it, **Then** the app makes its best guess from the
   page's text and clearly asks the visitor to check it before saving.
3. **Given** a page with no recognizable recipe, an invalid link, or a site that
   refuses the request, **When** the visitor submits it, **Then** they see a plain
   message saying what went wrong, the link stays in the box, and they are pointed
   to the other ways to add the recipe (Story 3).

---

### User Story 2 - Save and come back to recipes (Priority: P1)

After reviewing an imported recipe, the visitor saves it. Later they return and see
their recipes as a grid of photo cards, open any one, and delete ones they no longer
want.

**Why this priority**: Saving turns a one-time cleanup tool into a recipe box people
come back to.

**Independent Test**: Import and save three recipes, leave the site, return, and
confirm all three are shown and open correctly; delete one and confirm it is gone.

**Acceptance Scenarios**:

1. **Given** an imported recipe, **When** the visitor saves it, **Then** it appears
   in their library immediately and is still there when they come back later.
2. **Given** the library, **When** the visitor opens a recipe, **Then** it shows in
   the standard layout without needing the source site.
3. **Given** a saved recipe, **When** the visitor deletes it and confirms, **Then**
   it no longer appears in the library.
4. **Given** a link the visitor has already saved, **When** they try to import it
   again, **Then** they are told it is already saved and can open the existing copy.

---

### User Story 3 - Add a recipe when the link doesn't work (Priority: P2)

Some sites refuse requests that don't come from a person's browser, and some recipes
live in a social media caption or a note. The visitor can still add them:

- **Save from the page**: The visitor adds a "Save to Recipe Keeper" button to their
  browser's bookmarks bar once. On any recipe page they click it, and Recipe Keeper
  opens with that recipe ready to review. This works even on sites that refuse the
  link import, because the visitor's own browser reads the page they are already
  looking at.
- **Paste text**: The visitor copies a recipe's text (from a web page, a social media
  caption, a message or a note) and pastes it. The app splits it into a title,
  ingredients and steps for review.
- **Type it in**: The visitor fills in the same form by hand.

**Why this priority**: This is how ReciMe-style "it imports almost anything" coverage
is reached without the site's server getting around other sites' protections.

**Independent Test**: Install the bookmark button and use it on a recipe page; paste
the text of a recipe with "Ingredients" and "Instructions" headings; confirm both
produce a reviewable recipe.

**Acceptance Scenarios**:

1. **Given** the bookmark button is installed, **When** the visitor clicks it on a
   recipe page with structured recipe data, **Then** Recipe Keeper opens with that
   recipe ready to review, with the same result a working link import would give.
2. **Given** a page without structured recipe data, **When** the visitor clicks the
   bookmark button, **Then** Recipe Keeper opens with its best guess from the page
   text, marked for checking.
3. **Given** pasted text with ingredient and step sections, **When** the visitor
   submits it, **Then** the ingredients and steps are split into separate lists.
4. **Given** pasted text with no recognizable sections, **When** the visitor submits
   it, **Then** they get their best-guess split to fix by hand, never an error.

---

### User Story 4 - Cook from a recipe (Priority: P2)

In the kitchen, the visitor opens a saved recipe on their phone. They change the
servings and the ingredient amounts update. They tap ingredients to tick them off as
they gather them. They start cook mode, which shows one large step at a time and keeps
the screen from going to sleep.

**Why this priority**: This is what makes the recipe box pleasant to actually cook
from, which is the heart of the ReciMe experience.

**Independent Test**: Open a recipe for 4, change it to 8, and check the amounts
double; tick two ingredients; step through cook mode to the end.

**Acceptance Scenarios**:

1. **Given** a recipe with a known serving count, **When** the visitor changes the
   servings, **Then** every ingredient amount the app can read is scaled to match,
   and amounts it can't read are left as they were.
2. **Given** a recipe with no serving count, **When** the visitor scales it, **Then**
   they choose a multiplier (½×, 1×, 2×, 3×) instead.
3. **Given** the ingredient list, **When** the visitor taps an ingredient, **Then** it
   is shown as done, and tapping again undoes it.
4. **Given** cook mode, **When** the visitor moves through the steps, **Then** they see
   one step at a time in large text with their progress, can go back, can see the
   ingredients without leaving, and the screen stays awake where the device allows.

---

### User Story 5 - Edit and find saved recipes (Priority: P3)

The visitor fixes a mis-imported ingredient, adds a personal note ("use half the
salt"), and later finds the recipe by typing part of its name or an ingredient.

**Why this priority**: Imports are never perfect and libraries grow.

**Independent Test**: Edit a saved recipe's ingredient and note, reload, confirm the
changes stuck; search for a word from one title and one ingredient.

**Acceptance Scenarios**:

1. **Given** a saved recipe, **When** the visitor edits any field and saves, **Then**
   the change is kept and shown everywhere that recipe appears.
2. **Given** several saved recipes, **When** the visitor types into search, **Then**
   only recipes whose title or ingredients contain the typed words are shown.

---

### Edge Cases

- Some details are missing (no photo, no times, no servings): the recipe still
  imports, and missing parts are left out of the layout rather than shown blank.
  Cards without a photo get a simple placeholder.
- The page lists several recipes: the first one is imported, and the visitor can edit
  it afterwards.
- Ingredients or steps come in as one long block: they are split into one item per
  line or numbered step where possible.
- The source contains formatting or markup: only plain readable text is shown;
  nothing from the source can run on the site.
- The source page later changes or disappears: the saved copy is unaffected. A photo
  that stops loading is hidden.
- An ingredient amount the app can't read ("a pinch of salt", "salt to taste") is
  never changed by scaling.
- A page is very large: the bookmark button sends only what's needed and stops at a
  size limit, saying so if the text was cut short.
- The visitor uses a browser that doesn't support keeping the screen awake: cook mode
  still works, without that part.

## Requirements *(mandatory)*

### Functional Requirements

**Import**

- **FR-001**: Visitors MUST be able to import a recipe by pasting a single web link.
- **FR-002**: The system MUST read recipe details that the source page publishes in
  the standard structured recipe format most recipe sites use for search engines.
- **FR-003**: Every recipe MUST be shown in one standard layout, in this order: photo,
  title, source, time and servings, ingredients (one per line), steps (numbered),
  personal note.
- **FR-004**: Fields the source does not provide MUST be omitted, not shown empty.
- **FR-005**: Times MUST be shown in a plain human form (e.g. "1 hr 15 min").
- **FR-006**: Imported text MUST be shown as plain text only; nothing from the source
  may execute or change the site's appearance.
- **FR-007**: When a link import fails, the visitor MUST see a plain-language reason
  and MUST be pointed to the bookmark button, paste text and manual entry.
- **FR-008**: Visitors MUST review every import before saving it, and MUST be able to
  fix any field during review.
- **FR-018**: When a page has no structured recipe data, the system MUST attempt a
  best-guess recipe from the page's text, and MUST mark it as a guess for checking.
- **FR-019**: The site MUST offer a "Save to Recipe Keeper" bookmark button that, from
  any page the visitor is viewing, opens Recipe Keeper with that page's recipe ready
  to review. The page's content MUST go only to the visitor's own Recipe Keeper tab,
  never to the site's server.
- **FR-020**: Visitors MUST be able to paste recipe text and get it split into a
  title, ingredients and steps for review.
- **FR-021**: The site's server MUST identify itself honestly when fetching pages and
  MUST NOT try to get around a site's refusal; refusals go to the alternatives in
  FR-007.

**Save and return**

- **FR-009**: Visitors MUST be able to save a reviewed or hand-entered recipe.
- **FR-010**: Saved recipes MUST be kept in the visitor's own browser, with no
  account, and MUST still be available when the visitor returns later on the same
  device and browser. Saved recipes MUST NOT be sent to or stored by the site.
- **FR-011**: A saved recipe MUST keep its own copy of all its content.
- **FR-012**: The library MUST show saved recipes as cards with photo, title, total
  time and source, newest first.
- **FR-013**: Visitors MUST be able to delete a saved recipe, with a confirmation step.
- **FR-014**: Importing a link that is already saved MUST point the visitor to the
  existing copy instead of creating a duplicate.

**Cook**

- **FR-022**: Visitors MUST be able to scale a recipe by servings (when the serving
  count is known) or by multiplier (½×, 1×, 2×, 3×), with readable ingredient amounts
  updated and shown as kitchen-friendly fractions.
- **FR-023**: Visitors MUST be able to tick off ingredients and steps while cooking.
  Ticks last while the recipe is open and are not saved.
- **FR-024**: Visitors MUST be able to open a cook mode showing one step at a time in
  large text, with progress, previous/next, and access to the ingredients, and it
  MUST keep the screen awake where the browser supports it.
- **FR-025**: When a page, a bookmark-button capture or pasted text has no recipe
  data, the system SHOULD ask an AI model to read the recipe out of its text. The
  result MUST go to the review screen marked as read by AI, and the page-text guess
  MUST still be used when AI isn't available. AI use MUST stay under a daily token
  limit, and the add-recipe sheet MUST say that such text is sent to an AI model.
- **FR-026**: Visitors MUST be able to export every saved recipe to one file and
  import that file back, in the same browser or another one. Import MUST never
  delete recipes. Importing the same file again MUST change nothing, and copies of
  one recipe MUST never pile up as duplicates. An older copy MUST never overwrite
  newer edits or notes, and notes written here MUST survive a newer copy from
  elsewhere. Recipes deleted here MUST NOT come back unless the visitor asks. An
  import MUST be undoable, and it MUST say how many recipes were added, updated,
  already up to date, left out or unreadable. The library MUST show when recipes were last exported. The file format
  is in [contracts/backup-file.md](./contracts/backup-file.md).

**Edit and find**

- **FR-015**: Visitors MUST be able to edit every field of a saved recipe and add a
  free-text personal note. Every recipe page shows a Notes section, above the
  ingredients, that can be written in directly, without opening the full edit form. Notes support
  headings, bold, italic, strikethrough, highlight, links, bulleted, numbered and
  checklist items (tickable without editing), undo/redo and a preview. Cook mode
  shows them with the ingredients.
- **FR-016**: Visitors MUST be able to search saved recipes by words in the title,
  ingredients or tag names.
- **FR-027**: Visitors MUST be able to put a recipe in folders, such as Dinner, and
  a recipe MAY be in several. The library MUST show the folders with how many
  recipes each holds, and choosing one MUST show only its recipes. A recipe added
  while a folder is open MUST go in that folder. A new browser starts with
  Favorites, Dinner and Want to try.
- **FR-028**: Visitors MUST be able to tag recipes from a list of tags they keep. It
  starts with basic cuisines, main ingredients and dish types (American, Chinese,
  Mexican, Chicken, Salmon, Pasta, Dessert and so on). The library MUST let them
  filter by one or more tags, and cards MUST show a recipe's tags. Tags on a recipe
  MUST link to the library filtered by that tag. When tagging, tags named in the
  recipe's title or ingredients SHOULD be suggested first. Folders and tags MUST
  look and work differently: a folder is where a recipe is kept ("Save to
  folder"), a tag describes it.
- **FR-029**: Visitors MUST be able to add, rename and delete folders and tags.
  Names MUST be unique within folders and within tags, ignoring case. Deleting a
  folder or tag MUST take it off recipes and MUST NOT delete any recipe. Backups
  MUST carry folders, tags and each recipe's folders and tags. Importing MUST match
  them by id, then by name, MUST take the newer name when one was renamed, MUST NOT
  bring back ones deleted here, and MUST NOT take folders or tags off a recipe here.

**Site integration**

- **FR-017**: Recipe Keeper MUST appear as an app on the site alongside the existing
  apps and follow the site's existing conventions, including a to-do list of
  possible improvements shown on `/docs/todos`.

### Key Entities

- **Recipe**: One saved recipe. Title, optional photo, optional servings, optional
  prep/cook/total times, ordered ingredients, ordered steps, source link and site name
  (absent for pasted or hand-entered recipes), personal note, date saved, date edited.
- **Folder**: A named group of recipes, like Dinner. A recipe can be in several.
- **Tag**: A named label from the visitor's own list, like Mexican or Chicken.
- **Import attempt**: One link, bookmark-button or pasted-text import. Produces a recipe
  for review (possibly marked as a guess) or a reason it failed. Not kept.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For a test set of 20 links from popular recipe sites, at least 17 import
  with the correct title, full ingredient list and full step list on the first try,
  by link or, for sites that refuse the link, by the bookmark button.
- **SC-002**: A visitor goes from pasting a link to seeing the formatted recipe in
  under 5 seconds for typical recipe pages.
- **SC-003**: A visitor can import and save a recipe in 3 actions or fewer once "Add
  recipe" is open: paste, import, save. The bookmark button takes 2: click it, save.
- **SC-004**: 100% of saved recipes are still listed and open correctly when the
  visitor returns on a later day using the same device and browser.
- **SC-005**: Every recipe displays in the same layout and order, regardless of how it
  was added.
- **SC-006**: With 100 saved recipes, search results appear as the visitor types,
  with no noticeable delay.
- **SC-007**: Scaling a recipe from 4 to 8 servings doubles every amount written as a
  number, fraction or range, and leaves "to taste" style amounts untouched.

## Clarifications

### Session 2026-12-05

- Q: Where are saved recipes kept, and who can see them? → A: In the visitor's own
  browser, with no account. Syncing across devices can come later.
- Q: How should imports reach ReciMe-like coverage? → A: Layered: structured data,
  then a best guess from the page text, then a bookmark button that reads the page in
  the visitor's own browser, then paste text, then manual entry. The server never
  disguises itself to get past a site's refusal.

## Assumptions

- Saved recipes live only in the visitor's browser, like the site's other apps.
  They don't follow the visitor to another device or browser, and clearing browser
  data deletes them. The app says this plainly in the library. Syncing across
  devices (accounts and a database) goes on the to-do list. Export and import of a
  backup file (FR-026) was added on 2026-12-05, and folders and tags (FR-027 to
  FR-029) the same day.
- Importing directly from social media links (Instagram, TikTok) is not promised;
  those sites mostly hide content from servers. Their captions can be added through
  paste text. Reading recipes out of videos or photos is out of scope.
- The AI fallback (FR-025, added 2026-12-05) uses the owner's Anthropic account.
  During development that's a local `ant auth login` sign-in. The deployed site has
  no credentials, so there AI is skipped and the page-text guess is used. AI can't
  help with sites that block the server; the bookmark button covers those.
- The bookmark button works on desktop browsers. On phones, installing bookmarklets is
  awkward; a phone "share to Recipe Keeper" option needs an installable app and goes on
  the to-do list.
- Grocery lists, meal planning, collections or folders, unit conversion, sharing, and
  nutrition info are out of scope for v1 and go on the to-do list.
- Only the recipe facts (title, ingredients, steps, times, servings) and a link to the
  photo are kept; every imported recipe links back to its source.
- The layout is designed phone-first, since recipes are read in the kitchen.
