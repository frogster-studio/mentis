# PRD — A Theme gains an optional Wide Image for social carousels

Vocabulary: [apps/admin/CONTEXT.md](apps/admin/CONTEXT.md) (Theme Image, Wide Image, Published, Editor). Rules: [AGENTS.md](AGENTS.md), [apps/admin/AGENTS.md](apps/admin/AGENTS.md) (read `node_modules/next/dist/docs/` before Next code), [apps/api/AGENTS.md](apps/api/AGENTS.md), [docs/agents/conventions.md](docs/agents/conventions.md), [apps/admin/docs/ui-conventions.md](apps/admin/docs/ui-conventions.md), [ADR 0007](docs/adr/0007-theme-image-bytes-never-transit-the-api.md), [ADR 0008](docs/adr/0008-curation-rules-live-in-the-admin-client.md).

## Decisions

### The Wide Image

- A Theme keeps its Theme Image (portrait, 750 × 1024, shown in the app) and gains an optional Wide Image (16:9) for social carousels.
- Names: entity `wideImage`, column `wide_image` (varchar 255, nullable), admin contract `wideImage` (bucket path), app contract `wideImageUrl`. Never `thumbnail`, `horizontal_thumbnail`, `cover` or `secondaryImage` in code.
- Absent is `null`. There is no default image: no `default-wide.webp`, nothing in the bucket stands in.
- The Wide Image never gates Published; the 20-Ready gate stays the only staging rule.
- It lives in the same `theme-images` bucket, at `<theme-id>/<upload-id>/<immutable-theme-slug>-wide.webp`.
- Deleting a Theme deletes neither image from storage, as today.

### Image rule (browser only)

- The rule becomes one rule per slot. Theme Image: WebP, 750 × 1024 px exactly, at most 204 800 bytes, not animated. Wide Image: WebP, 1600 × 900 px exactly, at most 409 600 bytes, not animated.
- Extension, signature and MIME type must agree; nothing is converted, resized or re-encoded.
- The API and bucket cap stays 2 MiB for both slots, as in ADR 0007.
- The Anecdote drop zone keeps the Theme Image rule.

### API

- The three image routes take a `slot: "image" | "wideImage"` field, defaulting to `"image"`: `POST /admin/themes/image-upload-url`, `POST /admin/themes/:id/image/reset`, `POST /admin/themes/image-cleanup` (the cleanup token carries the slot). No `wide-image` route is duplicated.
- The Theme write carries `wideImage`, `expectedWideImage` and `wideImageUploadToken` beside the existing image fields; the admin Theme response carries `wideImage: string | null`.
- One create or update may set both images at once; a new Theme without a Wide Image file is born with `wideImage: null`.
- Upload authorization for the Wide Image binds the slot, the Theme, its slug and the previous Wide Image (or `null`), with the same Storage metadata checks (`image/webp`, non-empty, at most 2 MiB).
- A stale `expectedWideImage` answers 409, like the Theme Image.
- Reset of the `wideImage` slot sets `null`; resetting a Theme that has no Wide Image answers 400. Reset of the `image` slot is unchanged (back to `default.webp`).
- Cleanup deletes a path only when no Theme references it in `image` or in `wide_image`; a failed deletion returns a cleanup token, as today.
- `GET /app/themes` serves `wideImageUrl`: the composed public URL, or `null`. The mobile app ignores it.

### Admin

- The Theme form shows two drop zones stacked: label « Image principale » with grey subtitle « visible sur l'application » on the same line, then « Image secondaire » with « utile pour les réseaux sociaux ». The labels are front-only; the API keeps `image`.
- Each zone always shows its patron in its top-right corner, even when an image is present: a small frame at the slot's ratio with its dimensions marked (750/1024, 1600/900). The patron lives in `ImageDropZone`, so the Anecdote zone shows it too (750/1024).
- The preview takes the slot's ratio (16:9 for the Wide Image). The help line under each zone states the slot's own values (« Image WebP · 1600 × 900 px · 400 Ko maximum »).
- An empty Wide Image zone reads « Aucune image secondaire ».
- « Supprimer l'image » on the Wide Image opens the same confirmation dialog, without the default image preview, stating « Le thème n'aura plus d'image secondaire ».
- One SAVE (or « Create Theme ») uploads 0, 1 or 2 files, then sends one PATCH (or POST). The lost-response reconciliation and pending cleanup tokens cover both images.

### Carousel skill

- `fetch.ts` keeps reading `/app/*` only. A matched Theme whose `wideImageUrl` is `null` exits 1 with « Ajoute l'image secondaire du thème dans l'admin ». The no-argument listing appends « — sans image secondaire » to such Themes.
- `render.ts` draws the cover from `theme.wideImageUrl` in an 888 × 500 frame; the tilted card behind the logo on the last slide keeps `theme.imageUrl`.
- `SKILL.md` documents `wideImageUrl` in the spec's `theme`.

### Docs

- ADR 0007 is rewritten in place (forward-only) to cover both Theme images: one rule per slot, `null` instead of a default for the Wide Image, cleanup checking both columns. No new ADR.

### Test seams

- Image rule per slot: `apps/admin/src/features/curation/image-rule.test.ts` with `webp-fixtures.ts`.
- Upload, authorization, reset and cleanup per slot: `apps/api/src/curation/_tests/theme-image.service.spec.ts`.
- Admin routes: `apps/api/src/curation/_tests/admin-curation.e2e-spec.ts` (Nest testing module, fake repository).
- `/app/themes`: the catalog e2e beside it.
- Double upload and one write: `apps/admin/src/features/curation/theme-image-upload.test.ts`.
- Two-zone form: `apps/admin/src/features/curation/components/theme-image.test.tsx`.
- Carousel: no test suite; checked by running `fetch.ts` against a local stub and `render.ts` on a local 1600 × 900 fixture.

### Out of scope

- Any mobile screen (only test fixtures gain `wideImageUrl`).
- A « sans Wide Image » marker in the admin Themes list.
- Deleting images when a Theme is deleted; any background orphan collector.
- Any change to the Anecdote Image flow beyond receiving the patron.
- Writing a migration: Hugo generates it.

## Items

```json
[
  {
    "category": "api",
    "description": "ThemeEntity gains a nullable wideImage column (wide_image, varchar 255, a bucket path)",
    "steps": [
      "ThemeEntity declares wideImage: string | null on column wide_image, varchar 255, nullable",
      "No file is added under apps/api/src/_database/migrations/",
      "bun run check is green"
    ],
    "passes": false
  },
  {
    "category": "api",
    "description": "GET /app/themes serves wideImageUrl, the composed public URL or null",
    "steps": [
      "appThemeListResponseSchema requires wideImageUrl: z.url().nullable()",
      "A Theme with wideImage 'x/y/slug-wide.webp' answers wideImageUrl '<SUPABASE_URL>/storage/v1/object/public/theme-images/x/y/slug-wide.webp'",
      "A Theme with wideImage null answers wideImageUrl: null; imageUrl is unchanged",
      "Catalog e2e through the Nest testing module covers both cases",
      "Mobile test fixtures gain wideImageUrl; no mobile screen changes",
      "bun run check is green"
    ],
    "passes": false
  },
  {
    "category": "api",
    "description": "ThemeImageService signs, authorizes and cleans up per slot, and the admin contracts carry the Wide Image",
    "steps": [
      "Admin contracts: the Theme response carries wideImage: string | null; the write carries wideImage (nullable), expectedWideImage, wideImageUploadToken; upload and reset inputs carry slot 'image' | 'wideImage' defaulting to 'image'",
      "createUploadUrl with slot wideImage signs '<theme-id>/<upload-id>/<slug>-wide.webp'; a stale expectedWideImage throws Conflict",
      "authorize rejects a Wide Image token used for the image slot and vice versa, an expired token, a token bound to another Theme or previous Wide Image",
      "authorize checks Storage metadata for the Wide Image: image/webp, non-empty, at most 2 MiB",
      "cleanup refuses a path still referenced in image or in wide_image of any Theme; a failed removal returns a token carrying the slot",
      "theme-image.service.spec.ts covers every case above; admin test fixtures gain wideImage: null",
      "bun run check is green"
    ],
    "passes": false
  },
  {
    "category": "api",
    "description": "The admin Theme routes create, update and reset the Wide Image",
    "steps": [
      "POST /admin/themes without a Wide Image: wideImage null in the response",
      "POST /admin/themes with both upload tokens: both paths stored in one write",
      "PATCH /admin/themes/:id replacing the Wide Image: new path stored, previous Wide Image deleted, or a cleanupToken returned when deletion fails",
      "PATCH with a stale expectedWideImage: 409",
      "POST /admin/themes/:id/image/reset with slot wideImage: wideImage null, previous file cleaned; on a Theme without Wide Image: 400",
      "POST /admin/themes/:id/image/reset without slot: unchanged behaviour, back to default.webp",
      "admin-curation.e2e-spec.ts covers every case above with the fake repository",
      "bun run check is green"
    ],
    "passes": false
  },
  {
    "category": "admin",
    "description": "The image rule becomes one rule per slot: Theme Image 750 × 1024 / 200 Ko, Wide Image 1600 × 900 / 400 Ko",
    "steps": [
      "Wide Image rule: a 1600 × 900 WebP of 409 600 bytes passes; 409 601 bytes answers « L’image dépasse 400 Ko. »",
      "Wide Image rule: 750 × 1024 answers « L’image doit mesurer 1600 × 900 px. »",
      "Both rules refuse non-WebP, a mismatched extension or MIME type, and an animated VP8X",
      "Theme Image rule keeps every existing message and threshold",
      "image-rule.test.ts covers both rules with webp-fixtures.ts",
      "bun run check is green"
    ],
    "passes": false
  },
  {
    "category": "admin",
    "description": "ImageDropZone takes its rule and always shows its patron in the top-right corner",
    "steps": [
      "The zone validates dropped and picked files against the rule it receives",
      "The patron (a frame at the rule's ratio with its dimensions marked) renders top-right with an image present and without one",
      "The preview takes the rule's ratio; the help line states the rule's format, dimensions and maximum size",
      "The Anecdote form passes the Theme Image rule and shows the 750/1024 patron; its tests stay green",
      "bun run check is green"
    ],
    "passes": false
  },
  {
    "category": "admin",
    "description": "One SAVE uploads 0, 1 or 2 images, then sends a single Theme write",
    "steps": [
      "Two files: two signed uploads (slots image and wideImage), then one PATCH carrying both paths and tokens",
      "Only the Wide Image file: one upload with slot wideImage, then one PATCH; the Theme Image fields are unchanged",
      "No file: one PATCH, no upload",
      "A lost write response is reconciled against GET /themes for either uploaded path before reporting failure",
      "theme-image-upload.test.ts covers every case above",
      "bun run check is green"
    ],
    "passes": false
  },
  {
    "category": "admin",
    "description": "The Theme form shows « Image principale » and « Image secondaire » drop zones",
    "steps": [
      "Labels read « Image principale » with subtitle « visible sur l'application », then « Image secondaire » with subtitle « utile pour les réseaux sociaux »",
      "A Theme without Wide Image shows « Aucune image secondaire » in the second zone",
      "Dropping a 1600 × 900 WebP in the second zone marks the form dirty; SAVE stores it",
      "« Supprimer l'image » on the Wide Image opens a dialog stating « Le thème n'aura plus d'image secondaire », with no default image preview; confirming leaves the zone empty",
      "Pending cleanup tokens are kept and retried for either image",
      "theme-image.test.tsx covers every case above",
      "bun run check is green"
    ],
    "passes": false
  },
  {
    "category": "skill",
    "description": "The carousel cover draws the Wide Image at 888 × 500 and refuses a Theme without one",
    "steps": [
      "fetch.ts with MENTIS_API_URL on a local stub of /app/themes: a matched Theme with wideImageUrl null exits 1 with « Ajoute l'image secondaire du thème dans l'admin »",
      "fetch.ts without argument appends « — sans image secondaire » to Themes whose wideImageUrl is null",
      "render.ts on a spec whose wideImageUrl points to a local 1600 × 900 WebP: 01.png shows it in an 888 × 500 frame, uncropped",
      "The last slide's tilted card still uses theme.imageUrl",
      "SKILL.md lists wideImageUrl in the spec's theme",
      "bun run check is green"
    ],
    "passes": false
  },
  {
    "category": "docs",
    "description": "ADR 0007 is rewritten in place to cover both Theme images",
    "steps": [
      "States one rule per slot (750 × 1024 / 204 800 bytes and 1600 × 900 / 409 600 bytes), the slot field on the three routes, the -wide.webp path",
      "States that the Wide Image has no default: reset sets null and nothing in the bucket stands in",
      "States that cleanup checks both image and wide_image",
      "No banner, no history section; no new ADR file",
      "bun run check is green"
    ],
    "passes": false
  }
]
```

## Human steps

- After item 1: Hugo runs `bun run migration:generate`. Later items run on fake repositories and do not wait for it.
- After the merge: Hugo applies the migration and deploys the API on Railway (the column rides the already-granted `themes` table, so no SQL grant is expected).
- Hugo drops the Wide Images of the Published Themes in the admin and checks both drop zones by eye.
- Hugo runs a first real carousel on a Theme that has its Wide Image.
