# PRD — Editors associate Theme Objects with Themes

Vocabulary: [apps/admin/CONTEXT.md](apps/admin/CONTEXT.md) (Theme Object, Theme Image, Wide Image, Published, Editor). Rules: [AGENTS.md](AGENTS.md), [apps/admin/AGENTS.md](apps/admin/AGENTS.md) (read `node_modules/next/dist/docs/` before Next code), [apps/api/AGENTS.md](apps/api/AGENTS.md), [docs/agents/conventions.md](docs/agents/conventions.md), [apps/admin/docs/ui-conventions.md](apps/admin/docs/ui-conventions.md), [ADR 0003](docs/adr/0003-database-admits-only-the-api.md), [ADR 0005](docs/adr/0005-the-api-reaches-its-data-through-typeorm.md), [ADR 0008](docs/adr/0008-curation-rules-live-in-the-admin-client.md), [ADR 0010](docs/adr/0010-anecdote-images-transit-the-api-validated-never-transformed.md).

## Decisions

### The Theme Object

- A Theme Object is a picture associated with any number of Themes; a Theme holds any number of Theme Objects, zero included. No maximum, no order chosen by the Editor.
- Its file is stored once, however many Themes share it.
- Code says Theme Object (`themeObject`), never `object` alone; the French UI says « Objets ».
- It never gates Published.
- Its name is the file name without `.webp`, kept as typed. There is no rename: the Editor deletes and imports again.
- Names are unique, ignoring case, within one batch too. A taken name gets the first free number: `chat`, `chat-2`, `chat-3`. Importing `chat-2` when it exists gives `chat-2-2`. The API picks the free name.
- A name over 200 characters is refused.

### Image rule

- A static WebP of at most 4 MiB (4 194 304 bytes). An animated file or another format is refused.
- No required dimensions, no transparency check, nothing converted or resized.
- 4 MiB is a technical cap: Vercel refuses a request above about 4.5 MB.

### Storage and API

- The bytes transit the API, as for Anecdote Images: one call per file, `POST /admin/theme-objects?name=<name>` with the file as the raw body. The API reads the WebP header, never the `Content-Type`.
- The files live in their own public bucket, `theme-objects`, at a path that does not depend on the name.
- `GET /admin/theme-objects` lists every Theme Object with its id, name and public image URL.
- `DELETE /admin/theme-objects/:id` removes the file first, then the row; its associations go with the row. If storage fails, nothing is deleted and a retry finishes the job.
- Deleting a Theme removes its associations, never a Theme Object.
- The admin Theme response carries `objectIds`; the Theme write accepts an optional `objectIds`, on creation and on update. Omitted leaves the associations untouched; an empty list clears them.
- A Theme write ignores an id whose Theme Object no longer exists, and succeeds. Between two tabs, the last SAVE wins for the associations.
- ADR 0010 and `apps/api/AGENTS.md` are updated: the Theme Object route receives raw bytes too, and the service client also uploads and deletes Theme Object files.

### Admin: the Objets page

- A third workspace in the icon rail, « Objets », at `/objects`.
- A grid of square thumbnails, uncropped, with the name and the number of associated Themes underneath.
- French alphabetical order: accents and case ignored, `-2` before `-10`.
- The header search filters by name, like the Anecdotes one.
- The whole page accepts a drop of one or several files; a `+` button opens the file picker, several files allowed.
- The import starts on drop, without a Save. Each file stands alone: the valid ones are imported, the refused ones are listed with their reason.
- Files are sent one at a time. When the API's rate limit is reached, the import waits, then resumes the same file.
- A bin button shows on hover and on keyboard focus. Clicking a Theme Object does nothing else.
- Deleting asks for a confirmation that names the associated Themes, or says there is none.

### Admin: the Theme form

- Under the two image fields, an « Objets » field shows the thumbnails and names of the associated Theme Objects, and a « Choisir les objets » button that opens the window.
- The window lists every Theme Object with a search by name; a click toggles the association. Its only button is « Fermer ».
- A toggle changes the form alone. The existing SAVE is the only save of the page: it stores the associations with the rest, and leaving without it triggers the usual unsaved-changes warning.
- A Theme being created can already pick its Theme Objects; they go with « Create Theme ».
- Removing an association happens in the window only.

### Areas

- API: database entities, curation feature. Contracts: admin. Admin: workspace shell, curation feature.

### Test seams

- Entity metadata: the schema constraints spec.
- Contracts: the admin Theme and Anecdote contract specs.
- API routes: the Anecdote Image e2e for the raw body and storage, the admin curation e2e for Theme writes, both with fakes; the WebP fixtures of the curation tests.
- Admin: the Anecdotes workspace tests, the Theme image tests, the image rule and search unit tests.

### Out of scope

- `GET /app/themes` and every `/app` route, the mobile app, the carousel skill.
- Renaming or replacing a Theme Object, ordering them within a Theme.
- Any orphan file collector.

## Items

```json
[
  {
    "category": "schema",
    "description": "The Theme Object entity and its many-to-many association with Themes",
    "steps": [
      "The entity follows the shape of theme.entity.ts: generated uuid, unique name, storage path, timestamps",
      "The schema constraints spec proves the name is unique and the association cascades on both sides, never deleting a Theme or a Theme Object through the other",
      "No migration file is created or edited",
      "bun run check is green"
    ],
    "passes": false
  },
  {
    "category": "contracts",
    "description": "Admin schemas for Theme Objects, and objectIds on the Theme read and write",
    "steps": [
      "The list and single responses parse id, name and imageUrl",
      "The import query refuses an empty name and a name over 200 characters",
      "The Theme response requires objectIds; the Theme write parses with objectIds absent (left undefined), empty and filled, and refuses a non-uuid id",
      "Contract specs cover each case"
    ],
    "passes": false
  },
  {
    "category": "api",
    "description": "Pure function giving the first free Theme Object name",
    "steps": [
      "A free name comes back as typed",
      "chat with chat taken gives chat-2; with chat and chat-2 taken gives chat-3; a gap is filled by the first free number",
      "Chat with chat taken gives Chat-2",
      "chat-2 with chat-2 taken gives chat-2-2",
      "Unit spec covers each case"
    ],
    "passes": false
  },
  {
    "category": "api",
    "description": "POST /admin/theme-objects imports one WebP file under a free name",
    "steps": [
      "Without an Editor token: 401 or 403, as on the other /admin routes",
      "A static WebP of any dimensions: 201 with id, name and imageUrl, exactly the received bytes in the theme-objects bucket",
      "A taken name: 201 under the next free name",
      "A non-WebP or animated file: 400; a body over 4 194 304 bytes: 413; a failed storage upload: 502 and no row",
      "The raw parser covers this route and the Anecdote Image route only, each with its own limit",
      "e2e through the Nest testing module with fake storage and repository",
      "ADR 0010 and apps/api/AGENTS.md describe the second raw-body route, its bucket and its limit"
    ],
    "passes": false
  },
  {
    "category": "api",
    "description": "GET /admin/theme-objects lists them, DELETE /admin/theme-objects/:id removes one",
    "steps": [
      "GET answers every Theme Object with its composed public URL",
      "DELETE: 204, the file is removed before the row",
      "DELETE of an unknown id: 404",
      "DELETE with failing storage: 502 and the row is kept; a retry succeeds",
      "e2e covers each case"
    ],
    "passes": false
  },
  {
    "category": "api",
    "description": "The Theme routes read and store objectIds",
    "steps": [
      "GET /admin/themes carries each Theme's objectIds, with both Question counts unchanged",
      "Every route answering a Theme (create, update, staging, image reset) carries its stored objectIds",
      "POST and PATCH with objectIds store exactly that set; PATCH without it leaves the associations untouched; PATCH with [] clears them",
      "An id whose Theme Object no longer exists is ignored and the write succeeds",
      "The admin curation e2e covers each case; GET /app/themes is unchanged"
    ],
    "passes": false
  },
  {
    "category": "admin",
    "description": "Pure functions: Theme Object order, search and file check",
    "steps": [
      "Order ignores accents and case and puts -2 before -10",
      "Search by name reuses the Anecdote search's word matching; an empty query keeps everything",
      "The file check accepts a static WebP of any dimensions and refuses another format, an animated file, a file over 4 MiB and a name over 200 characters, each with its French message",
      "The Theme and Wide Image rules behave as before",
      "Unit tests cover each case"
    ],
    "passes": false
  },
  {
    "category": "admin",
    "description": "The Objets page shows every Theme Object in a searchable grid",
    "steps": [
      "The icon rail links to /objects, labelled « Objets », current on that page",
      "The grid shows each thumbnail uncropped with its name and its number of Themes, in French alphabetical order",
      "The header search filters by name and survives a refresh through the URL",
      "Loading, error, empty and no-match states are shown",
      "Component tests cover the order, the counts and the search"
    ],
    "passes": false
  },
  {
    "category": "admin",
    "description": "Dropping files on the Objets page imports them as a batch",
    "steps": [
      "A drop anywhere on the page, or the + button's picker, accepts several files and starts at once",
      "Files are sent one at a time with visible progress",
      "Refused files are listed with their name and reason while the others are imported",
      "A 429 makes the import wait then resend the same file; any other failure lists the file and moves on",
      "The grid shows the imported Theme Objects under the names the API returned",
      "Component tests cover a mixed batch, a 429 and a server failure"
    ],
    "passes": false
  },
  {
    "category": "admin",
    "description": "A Theme Object is deleted from the Objets page after a confirmation",
    "steps": [
      "The bin button appears on hover and on keyboard focus, with an aria-label and a title",
      "The confirmation names every associated Theme, or says there is none",
      "Cancelling sends nothing; confirming deletes, then refreshes the grid and the Themes",
      "A failure keeps the Theme Object on screen and shows the message",
      "Component tests cover each case"
    ],
    "passes": false
  },
  {
    "category": "admin",
    "description": "The Theme form associates Theme Objects through a window, saved by the existing SAVE",
    "steps": [
      "Under the two image fields, « Objets » shows the associated thumbnails and names",
      "« Choisir les objets » opens a window with every Theme Object, a search and a single « Fermer » button",
      "A toggle sends nothing and makes the form dirty; toggling back makes it clean",
      "SAVE sends objectIds with the rest; « Create Theme » does too",
      "After the save the form is clean and shows the stored associations; an image reset keeps unsaved toggles",
      "Component tests cover each case"
    ],
    "passes": false
  }
]
```

## Human steps

- After item 1, before item 2: Hugo runs `bun run migration:generate`, reviews the migration and commits it to the branch.
- After the last item, before the API is deployed: Hugo runs `migration:run`, then the dashboard SQL: RLS and `service_role` grants on the two new tables, and the public bucket `theme-objects` limited to `image/webp` and 4 194 304 bytes. Without the tables, the admin Theme routes fail.
- After the deployment: Hugo drops the 15 files of `.private/objets` on the Objets page, then associates a few with a Theme to check.
