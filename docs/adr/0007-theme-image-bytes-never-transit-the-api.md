# Theme image bytes never transit the API

`apps/api` is the sole database and storage gateway, yet Theme image bytes never pass through it. A Theme holds two images: its Theme Image (`image`, shown in the app) and an optional Wide Image (`wideImage`, for social carousels). The browser checks each file against its slot's image rule and uploads it exactly as dropped: nothing converts, resizes or re-encodes it. The curation surface mints a signed upload URL for the `theme-images` bucket; the browser PUTs the file straight to Supabase Storage, and public reads stay on the CDN. For Theme images, "storage writes go through the API" therefore means the API is the sole authorizer of write access, not the byte conduit.

Routing bytes through the API would collide with its JSON-only 64 kb body cap and re-introduce the ~4.5 MB Vercel body cap on the admin BFF hop. Validation already happens in the browser before upload.

## Image replacement and reset

Both images travel the same routes, which take a `slot` field, `"image"` or `"wideImage"`, defaulting to `"image"`: `POST /admin/themes/image-upload-url`, `POST /admin/themes/:id/image/reset` and `POST /admin/themes/image-cleanup`. No route is duplicated per slot.

Dropping a file checks it against its slot's rule and creates a local preview. SAVE uploads each dropped file as is, the Theme Image to `<theme-id>/<upload-id>/<immutable-theme-slug>.webp` and the Wide Image to `<theme-id>/<upload-id>/<immutable-theme-slug>-wide.webp`, then sends one Theme write carrying both. Fresh folders prevent overwriting an image that is still associated with a Theme and avoid stale CDN responses. The API signs an authorization binding each upload to its slot, its Theme and that slot's previous image/version, checks Storage metadata, and saves the references through TypeORM with a row lock and an optimistic version check; a stale expected image of either slot answers 409.

Every new Theme starts with `default.webp` as its Theme Image unless its initial custom upload succeeds, and with a `null` Wide Image unless one is uploaded. Reset switches the Theme Image back to `default.webp`, which the API never deletes. The Wide Image has no default: its reset sets `null`, nothing in the bucket stands in, and resetting a Theme without one answers 400. A Wide Image never gates Published. Custom images are deleted only after the new reference is persisted and only if no Theme still references them in `image` or in `wide_image`.

Postgres and Storage cannot share a transaction. If a deletion fails after persistence, the new image (or default, or `null`) remains associated. The response carries one signed cleanup token per failed deletion, each bound to its slot; the admin retains pending tokens in local storage and offers an explicit retry, including after a page reload. Cleanup always rechecks references in both columns. A lost write response is reconciled against the catalog, for either uploaded path, before the browser reports failure.

## Consequences

- The API never sees Theme image content. The browser enforces one rule per slot: extension, MIME type and WebP signature agree, the VP8X animation flag is unset, and the header reads exactly 750 × 1024 px with at most 204 800 bytes for the Theme Image, or exactly 1600 × 900 px with at most 409 600 bytes for the Wide Image. The Anecdote Image screen shares the Theme Image rule. A JPEG or PNG is refused, never converted. The bucket accepts only `image/webp`; the API checks the stored MIME type and size before persisting a new reference.
- The API and the bucket cap either image at 2 MiB, not at its rule's size, so legacy Theme Images of any ratio stay valid. The rules live in the browser alone: a signed upload that skips them still lands if it is a WebP within 2 MiB.
- A failed database save or a browser closing after upload can leave an unreferenced WebP. These objects are deliberately not deleted after an ambiguous write response, since that could remove a committed image. Deleting a Theme deletes neither of its images. There is no background orphan collector.
- Cleanup retries live in the originating browser. Clearing its storage, losing a reset response, or rotating the signing secret can require manual cleanup of an unreferenced object. Associated images remain valid.
- Existing object paths remain readable; images acquire slug-based paths when replaced. No bulk rewrite of catalog images is required.
- `GET /app/themes` serves `wideImageUrl`, the composed public URL or `null`, beside `imageUrl`; the app ignores it.
- If the API ever needs to inspect or transform Theme image bytes server-side, this ADR reopens.
