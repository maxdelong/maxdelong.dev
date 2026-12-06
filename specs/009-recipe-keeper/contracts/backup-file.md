# Contract: Backup file

Export writes every saved recipe to one JSON file, and import reads it back.
The code is in `lib/recipe-keeper/backup.ts`. The same shape is meant to be the
upload payload when recipes move to a database (research.md §18).

## File

Named `recipe-keeper-YYYY-MM-DD-HHMM.json` (local time), UTF-8, pretty-printed.

```json
{
  "format": "recipe-keeper",
  "version": 1,
  "exportedAt": "2026-12-05T18:30:00.000Z",
  "recipes": [
    {
      "id": "3f0c9a5e-2b1d-4c7e-9a61-0d2f4b8e7c13",
      "savedAt": "2026-12-01T10:00:00.000Z",
      "updatedAt": "2026-12-04T09:12:44.120Z",
      "title": "Garlic Pasta",
      "imageUrl": "https://example.com/pasta.jpg",
      "servings": "4 servings",
      "prepMinutes": 10,
      "cookMinutes": 15,
      "totalMinutes": 25,
      "ingredients": ["For the sauce:", "1 ½ cups cream"],
      "steps": ["Boil the pasta."],
      "sourceUrl": "https://example.com/garlic-pasta",
      "sourceName": "Example",
      "note": "- [x] Use **less** salt",
      "folderIds": ["e6b1…"],
      "tagIds": ["0c3d…"]
    }
  ],
  "folders": [{ "id": "e6b1…", "name": "Dinner", "updatedAt": "2026-01-01T00:00:00.000Z" }],
  "tags": [{ "id": "0c3d…", "name": "Italian", "updatedAt": "2026-12-05T18:02:11.000Z" }]
}
```

Each recipe has exactly the `Recipe` fields in data-model.md:
- `id` is a version 4 UUID.
- Timestamps are ISO 8601 in UTC.
- `note` is the Markdown-style text described in `lib/recipe-keeper/notes.ts`.
- Photos are links to the original site. Image files aren't included.
- `folders` and `tags` are every folder and tag in this browser, used or not.
  Files made before they existed have neither, and their recipes have no
  `folderIds` or `tagIds`; both read as empty.

## Versioning

- `version` changes only for changes an older reader can't handle, such as a
  renamed or re-typed field.
- New optional fields keep `version: 1`. Readers drop fields they don't know.
- A file with a higher `version` than the app knows is refused with "made by a
  newer version" rather than half-read.
- The browser's own storage value (`{ version: 1, recipes }`, no `format`) is
  also accepted. That lets data be recovered from `recipe-keeper:recipes:unreadable`.

## Reading

Each entry is checked with the same type guard as storage, then cleaned:
- Unknown fields are dropped.
- Timestamps are normalized to UTC.
- A timestamp more than 5 minutes ahead of this device's clock is pulled back to
  now. Otherwise a device with a wrong clock would win every merge forever.
- `savedAt` is never later than `updatedAt`.
- An id that isn't a UUID is converted (old dashless ids). Failing that, it is
  replaced with a UUID made from the recipe's content and `savedAt`
  (`idFromText`), so importing the same file again finds the same recipe instead
  of adding it again.

Folders and tags are cleaned the same way: unknown fields dropped, names trimmed
and unique, and ids that can't be UUIDs replaced with one made from the name.

Entries that still fail, such as no title or a bad timestamp, are skipped and
counted. A file with no usable recipes is refused, and so is a file over 20 MB. A
leading byte-order mark, which some editors and cloud drives add, is ignored.

## Exporting

- Recipes are read from storage at the moment of export, not from the page's copy,
  in case another tab saved since.
- The file is read back with the same checks before it's offered for download. If
  any recipe doesn't survive, nothing downloads and the visitor is told.
- File names include the time (`recipe-keeper-2026-12-05-1830.json`), so exports
  on the same day don't collide and sort in order.

## Merging

Import never deletes, and importing the same file again changes nothing.

Folders and tags go first. Each one in the file matches a saved one by id, then by
name ignoring case.
- Same id, and the file's `updatedAt` is later: the file's name is used, so a
  rename on one device carries over, unless another label here already has that
  name.
- No match: it's added, keeping its id and `updatedAt`, unless it was deleted here.

The file's recipes are then pointed at the ids used here, and any id that doesn't
match a folder or tag here is dropped. A label without `updatedAt` counts as the
oldest possible, and a time more than 5 minutes ahead is pulled back to now.

For each recipe in the file, find the saved copy. Match by `id` first, then by
normalized source link (the duplicate rule in research.md §10), then by content.
Content means title, ingredients and steps, ignoring case, spacing and notes, so
typed-in recipes saved separately on two devices match.

1. **No match**: add it. The exception is a recipe deleted in this browser after
   that copy was last edited; it's left out (see Deleted recipes).
2. **The saved copy is as new or newer**: leave it exactly as it is. An old backup
   can never overwrite newer edits or notes.
3. **The file's copy is newer**: it replaces the saved copy, but:
   - the saved `id` is kept, so links still work
   - the earlier `savedAt` is kept
   - any note text the saved copy has that the newer copy lacks is kept, below a
     `## From another copy` heading, so notes written on this device are never
     wiped by a copy from another device
   - folders and tags the saved copy has are kept alongside the newer copy's
   - if the result says the same thing as the saved copy, nothing changes
4. A recipe listed twice in one file is merged once.

Because a merged recipe takes the newer `updatedAt`, importing the same file again
falls under rule 2 and changes nothing.

The visitor sees a summary such as "2 new recipes added, 1 updated to a newer copy,
4 already up to date, 1 recipe you deleted here left out." When notes were
combined, it also says "Your notes on 1 recipe were kept under 'From another copy'."

## Deleted recipes

Deleting a recipe records `{ id, sourceUrl, deletedAt }` under the
`recipe-keeper:deleted` key, keeping the last 1,000. On import, a recipe with no
saved match is left out if it matches a deletion by id or source link and wasn't
edited after the deletion. The summary offers "Add the deleted ones back", which
imports them anyway and forgets those deletions. These records are the start of
the `deleted_at` tombstones a database sync will need. They aren't in the backup
file yet; adding them later is an optional field.

## Undo

Before an import changes anything, the stored value is copied to
`recipe-keeper:before-import`, together with the value the import wrote. When
the import added folders or tags, the same is kept for `recipe-keeper:labels`. "Undo
import" restores the copy, but only while storage still matches what the import
wrote. If recipes were changed since, undo is refused rather than throwing that
work away. If the browser refuses to save an import (out of space), nothing
changes.
