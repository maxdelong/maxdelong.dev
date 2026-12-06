# Changelog

## December 2026

### Site

- App pages no longer show their to-do cards underneath, so nothing gets in the way
  of using them. Every app's possible improvements are still on the
  [to-do list](/docs/todos).

### Recipe Keeper

- Tidier on phones: a shorter search box, folder and tag rows that scroll without
  a scrollbar, bigger tag and folder buttons when choosing them, "Edit folders &
  tags" moved below the recipes, and cook mode's top bar on one line. The bookmark
  button only shows on computers, since phones have no bookmarks bar.
- Notes sit right under the photo and Start cooking, above the ingredients, so
  your tips are the first thing you see.

### Recipe Keeper

- New app: paste a link from a recipe site and get just the recipe, in the same clean
  layout every time. It's saved in your browser, with no account.
- For sites that block the link import, a "Save to Recipe Keeper" bookmark button
  reads the page you're already on. You can also paste a recipe's text, like a social
  media caption, or type it in.
- Change the servings and the amounts update. Tick off ingredients and steps as you
  go, or start cook mode for one big step at a time with the screen kept awake.
- Each step shows the amounts it uses beside it, in cook mode too. The recipe photo
  sits smaller, next to the title.
- Every recipe has a Notes section you can write in straight from the recipe page. It
  has headings, bold, italic, strikethrough, highlight, links, bulleted and numbered
  lists, checklists you can tick off, undo and redo, and a preview. Cook mode shows
  it alongside the ingredients.
- Export all your recipes to a file, and import it back in this browser or another
  one. Importing adds what's missing and keeps the newest edit of each recipe. It
  never deletes anything, never duplicates recipes when you import again, never
  lets an old backup overwrite newer notes, and doesn't bring back recipes you
  deleted unless you ask. An import can be undone. The library shows when you last
  exported.
- Folders and tags. Folders are where you keep recipes: "Save to folder" on a
  recipe puts it in Dinner, Favorites or your own, and the library has a row of
  folders. Tags say what a recipe is, from your own list that starts with basics
  like Chinese, American, Mexican, Chicken and Salmon. Tags show on recipe cards,
  tapping one shows every recipe with it, and tags named in the recipe are
  suggested first. Search finds tags too, and a recipe added while a folder is
  open goes in that folder. Rename, add or delete them from "Edit folders & tags";
  deleting one never deletes a recipe. Backups carry them, including renames, and
  importing matches them by name so nothing doubles up.
- When a page or a pasted caption has no recipe data, AI reads the recipe out of the
  text, including the recipe's own tips for Notes, and the review screen says so.
  For now this only runs on a local copy of the site; the live site uses the
  page-text guess.

## November 2026

### Agentic Dev

- New guide to what's changing in agentic development, with recommended tools, a loop
  safety checklist and numbered sources. It was last checked on November 6, 2026.

### Five new apps

- **Daily Fetch:** one throw a day, with the same dog and wind for everyone.
- **Lunch Roulette:** spin your own list of places, and pay for your vetoes.
- **True Cost of a Car:** compare two cars by what they really cost.
- **Work Backward:** enter when you need to be there and find out when to start.
- **Emoji Search:** find any emoji by name, keyword or category, even with a typo, and
  copy it with one click.
- Every app now shows its to-do list, all gathered on one [to-do page](/docs/todos).

### Hero Roulette

- New app: spin a random Dota 2 hero, a loose game plan and a house rule. The first
  reroll is free, and the rest come with punishments.

### Site redesign and docs

- New compact design with a proper sidebar, app cards, the Geist font and a dark
  theme that follows your system.
- Added this docs section, published from Markdown files in the repo.

### Dog Tower Defense 2.0

- Seven breeds, with the German Shepherd as the best of them.
- Two upgrade paths per breed, and the Alpha Command ability.
- Twenty rounds, ten intruder types, hidden and prickly traits, spraying skunks and
  splitting bosses.
- Place dogs anywhere on the grass, choose who they target, sell them, and run the
  game at up to 3× speed.

### Maintenance

- Reworked the first version's wave pacing, which ended in under 3 seconds.
- Upgraded Next.js and other dependencies to resolve security advisories.
- Added CI and Dependabot.

## August 2026

- First version: site shell, Dota Tracker and a small Dog Tower Defense.
