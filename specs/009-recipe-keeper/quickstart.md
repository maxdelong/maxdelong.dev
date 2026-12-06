# Quickstart: Recipe Keeper

How to check that the feature works end to end.

## Prerequisites

- Node.js 24 (`package.json` pins `"node": "24.x"`). Check with `node -v`.
  If it isn't installed: `brew install node@24`, or use nvm.
- Dependencies installed: `npm install`

No environment variables or API keys are needed. Without them, the AI fallback
(research.md §17) is skipped and the page-text guess is used. To try AI locally:

```bash
brew install anthropics/tap/ant
ant auth login          # or set ANTHROPIC_API_KEY in .env.local
```

Then restart `npm run dev`. Paste a social media caption into Paste text: the
review banner should say "AI read this one from the page text."

## Automated checks

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

These are the same commands CI runs. The unit tests cover extraction,
normalization, durations, URL safety, duplicate detection, search and
storage (research §11).

## Manual checks

Start the site with `npm run dev`, then open
http://localhost:3000/recipe-keeper.

1. **Import (Story 1, SC-001, SC-002)**: Paste links from about 20 recipe pages
   across different sites: large recipe sites, food blogs that use WordPress
   recipe plugins, and a newspaper food section. At least 17 should show the
   right title, every ingredient and every step, each within about 5 seconds.
   Write down any that fail, with the reason shown, and add them to the app's
   to-do list.
2. **Consistent layout (SC-005, FR-003, FR-004, FR-005)**: Every imported recipe
   shows its fields in the same order. Missing fields are left out rather
   than shown blank, and times read like "1 hr 15 min".
3. **Failures (FR-007)**: Try each of these. Each should show a plain message,
   keep the pasted text in the box, and offer manual entry.
   - `not a link`
   - A page with no recipe, e.g. a Wikipedia article
   - A link to a `.jpg`
   - `http://localhost:3000`
   - `http://169.254.169.254/` (the server must refuse it, not fetch it)
4. **Save and return (Story 2, SC-003, SC-004)**: Paste, import and save in 3
   actions. Close the tab, reopen `/recipe-keeper`, and the recipe is listed
   newest-first with its photo. Open it at `/recipe-keeper/<id>`.
5. **Duplicates (FR-014)**: Paste the same link again, with `?utm_source=x`
   added. You should be told it's already saved, with a link to it, and no
   second copy should be made.
6. **Edit and search (Story 3)**: Change an ingredient and add a note, then
   reload. The changes are still there. Search for one word from a title and
   one ingredient word, and only matching recipes are shown.
7. **Delete (FR-013)**: Delete a recipe. You're asked to confirm first, and
   afterwards it's gone from the list.
8. **Bookmark button (Story 3, FR-019)**: Drag "Save to Recipe Keeper" from the
   Add recipe sheet to the bookmarks bar. Open a recipe page on another site and
   click it. Recipe Keeper opens with the recipe ready to review, and the
   address bar no longer shows `#import=`. In the dev server's terminal, no
   request carries the page's content.
9. **Paste text (FR-020)**: Paste a recipe with "Ingredients" and "Instructions"
   headings, and the sections split correctly. Paste a social caption with no
   headings, and you get an editable best guess with no error.
10. **Guessed import (FR-018)**: Import a page that has no structured data. The
    review shows the "check it" banner.
11. **Scaling and ticks (Story 4, SC-007)**: On a recipe for 4, set 8. "1 ½ cups"
    becomes "3 cups", "2-3 cloves" becomes "4-6 cloves", and "salt to taste"
    doesn't change. Tick ingredients and steps.
12. **Cook mode (FR-024)**: Start cooking, step through with the buttons and the
    arrow keys, open the ingredients, and exit. On a phone, the screen doesn't
    dim while it's open.
13. **Phone layout**: In the browser's device toolbar at about 390 px wide, the
   recipe reads cleanly without scrolling sideways.
14. **Backup (FR-026)**: With a few recipes saved, click Export all; a
    `recipe-keeper-YYYY-MM-DD.json` file downloads and the panel shows today as
    the last export. In a private window (or after clearing site data), click
    Import and choose the file; every recipe comes back. Import it again: they're
    all "already up to date" and nothing is duplicated. Add a note to one recipe,
    then import the old file: the note stays. Delete a recipe and import the old
    file: it's left out, and "Add the deleted one back" restores it. After any
    import, "Undo import" puts things back.
15. **Site integration (FR-017)**: Recipe Keeper appears in the sidebar and on
   the home page. Its to-do cards show on `/docs/todos`, not on its own page.
