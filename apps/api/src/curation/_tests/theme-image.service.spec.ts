import { type AdminThemeWrite, DEFAULT_THEME_IMAGE } from "@mentis/contracts/admin";
import { ThemeImageSlotEnum } from "@mentis/contracts/enums";
import { ConflictException } from "@nestjs/common";
import { createClient, StorageApiError, type SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeEntity } from "../../_database/entities/theme.entity";
import { testEnv } from "../../_tests/test-env";
import { CurationRepository } from "../repositories/curation.repository";
import { CurationService } from "../services/curation.service";
import { ThemeImageService } from "../services/theme-image.service";

const id = "5c2e0d3a-0000-4000-8000-000000000001";
const categoryId = "3f1d0d3a-0000-4000-8000-000000000001";
let current: ThemeEntity;
let events: string[];
const storage = {
  createSignedUploadUrl: vi.fn(),
  info: vi.fn<ReturnType<SupabaseClient["storage"]["from"]>["info"]>(),
  remove: vi.fn(),
};
const repository = {
  findTheme: vi.fn(),
  isImageReferenced: vi.fn(),
  updateTheme: vi.fn(),
  createTheme: vi.fn(),
};
let images: ThemeImageService;
let curation: CurationService;
const write = (image = current.image): AdminThemeWrite => ({
  name: current.name,
  categoryId,
  image,
  expectedImage: current.image,
  wideImage: current.wideImage,
});
const sign = () =>
  images.createUploadUrl({
    slot: ThemeImageSlotEnum.IMAGE,
    themeId: id,
    name: "Nom modifié",
    expectedImage: current.image,
  });
const signWide = () =>
  images.createUploadUrl({
    slot: ThemeImageSlotEnum.WIDE_IMAGE,
    themeId: id,
    name: "Nom modifié",
    expectedImage: current.wideImage,
  });
const writeWide = (upload: { path: string; token: string }): AdminThemeWrite => ({
  ...write(),
  wideImage: upload.path,
  wideImageUploadToken: upload.token,
});
const resetImage = (expectedImage: string) =>
  curation.resetThemeImage(id, { slot: ThemeImageSlotEnum.IMAGE, expectedImage });
const slotOf = (token: string) =>
  JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString()).slot;

beforeEach(() => {
  vi.resetAllMocks();
  events = [];
  current = Object.assign(new ThemeEntity(), {
    id,
    categoryId,
    slug: "les-simpson",
    name: "Les Simpson",
    image: "old.webp",
    wideImage: null,
    published: false,
    themeObjects: [],
    updatedAt: new Date("2026-09-01T00:00:00Z"),
  });
  repository.findTheme.mockImplementation(async (themeId) =>
    themeId === current.id ? { ...current } : null,
  );
  repository.isImageReferenced.mockImplementation(
    async (path) => path === current.image || path === current.wideImage,
  );
  repository.updateTheme.mockImplementation(async (patch, expected) => {
    events.push("database");
    if (expected.image !== current.image) throw new ConflictException();
    current = Object.assign(new ThemeEntity(), current, patch, { themeObjects: [] });
    return current;
  });
  repository.createTheme.mockImplementation(async (theme) =>
    Object.assign(new ThemeEntity(), theme, { id: theme.id ?? id, themeObjects: [] }),
  );
  storage.createSignedUploadUrl.mockImplementation(async (path) => ({
    data: { signedUrl: `https://storage.example/${path}` },
    error: null,
  }));
  storage.info.mockImplementation(async () => {
    events.push("verify-upload");
    return {
      data: {
        id: "object-id",
        name: "image.webp",
        bucketId: "theme-images",
        version: "version-id",
        createdAt: "2026-09-16T00:00:00Z",
        contentType: "image/webp",
        size: 1024,
      },
      error: null,
    };
  });
  storage.remove.mockImplementation(async () => {
    events.push("delete");
    return { error: null };
  });
  images = new ThemeImageService(
    { storage: { from: () => storage } } as unknown as SupabaseClient,
    testEnv,
    repository as unknown as CurationRepository,
  );
  curation = new CurationService(repository as unknown as CurationRepository, images, testEnv);
});

describe("image authorization", () => {
  it("uses the immutable slug and unique folders, even when the theme is renamed", async () => {
    const first = await sign();
    const second = await sign();
    expect(first.path).toMatch(new RegExp(`^${id}/[a-f0-9-]{36}/les-simpson.webp$`));
    expect(second.path).not.toBe(first.path);
    expect(storage.createSignedUploadUrl.mock.calls[0]).toEqual([first.path]);
  });
  it("derives the initial slug and separates new themes with colliding names", async () => {
    const input = {
      slot: ThemeImageSlotEnum.IMAGE,
      name: "Été & Soleil",
      expectedImage: DEFAULT_THEME_IMAGE,
    };
    const first = await images.createUploadUrl(input);
    const second = await images.createUploadUrl(input);
    expect(first.path).toMatch(/\/ete-soleil.webp$/);
    expect(second.path.split("/")[0]).not.toBe(first.path.split("/")[0]);
  });
  it("refuses signing against a stale image", async () => {
    await expect(
      images.createUploadUrl({
        slot: ThemeImageSlotEnum.IMAGE,
        themeId: id,
        name: "Les Simpson",
        expectedImage: "stale.webp",
      }),
    ).rejects.toThrow(ConflictException);
    expect(storage.createSignedUploadUrl).not.toHaveBeenCalled();
  });
  it("reports signing failure without changing the theme", async () => {
    storage.createSignedUploadUrl.mockResolvedValue({ error: new Error("offline") });
    await expect(sign()).rejects.toThrow("préparer");
    expect(current.image).toBe("old.webp");
  });
  it("rejects an arbitrary path and tampered authorization", async () => {
    await expect(curation.updateTheme(id, write("arbitrary.webp"))).rejects.toThrow("invalide");
    const upload = await sign();
    await expect(
      curation.updateTheme(id, { ...write(upload.path), imageUploadToken: `${upload.token}x` }),
    ).rejects.toThrow("invalide");
    expect(repository.updateTheme).not.toHaveBeenCalled();
  });
  it("rejects replaying an upload after the image has been reset", async () => {
    const upload = await sign();
    current.updatedAt = new Date("2026-09-02T00:00:00Z");
    await expect(
      curation.updateTheme(id, { ...write(upload.path), imageUploadToken: upload.token }),
    ).rejects.toThrow("plus valide");
    expect(repository.updateTheme).not.toHaveBeenCalled();
  });
  it("rejects an expired authorization", async () => {
    const upload = await sign();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 3 * 60 * 60 * 1000);
    await expect(
      curation.updateTheme(id, { ...write(upload.path), imageUploadToken: upload.token }),
    ).rejects.toThrow("plus valide");
    vi.restoreAllMocks();
  });
  it.each([null, {}])(
    "accepts actual Storage info through the SDK with metadata %j",
    async (metadata) => {
      const upload = await sign();
      const fetchInfo = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: "object-id",
            name: upload.path,
            bucket_id: "theme-images",
            version: "version-id",
            created_at: "2026-09-16T00:00:00Z",
            content_type: "image/webp",
            size: 2 * 1024 * 1024,
            metadata,
          }),
          { headers: { "content-type": "application/json" } },
        ),
      );
      const supabase = createClient("https://storage.example", "test-key", {
        global: { fetch: fetchInfo },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const service = new ThemeImageService(
        supabase,
        testEnv,
        repository as unknown as CurationRepository,
      );
      await expect(
        service.authorize({ ...write(upload.path), imageUploadToken: upload.token }, current),
      ).resolves.toBe(id);
      expect(fetchInfo).toHaveBeenCalledWith(
        `https://storage.example/storage/v1/object/info/theme-images/${upload.path}`,
        expect.objectContaining({ method: "GET" }),
      );
    },
  );
  it("reports Storage lookup failure without blaming file size", async () => {
    const upload = await sign();
    storage.info.mockResolvedValue({
      data: null,
      error: new StorageApiError("not found", 404, "404"),
    });
    await expect(
      curation.updateTheme(id, { ...write(upload.path), imageUploadToken: upload.token }),
    ).rejects.toThrow("Impossible de vérifier");
    expect(repository.updateTheme).not.toHaveBeenCalled();
  });
  it.each([
    [{ contentType: "image/jpeg", size: 100 }, "format WebP"],
    [{ size: 2 * 1024 * 1024 + 1 }, "dépasse 2 Mo"],
    [{ size: 0 }, "vide"],
    [{ size: undefined }, "indisponible"],
    [{ size: Number.NaN }, "indisponible"],
  ])("refuses invalid stored upload info %j", async (patch, message) => {
    const upload = await sign();
    const result = await storage.info(upload.path);
    if (!result.data) throw new Error("Missing test fixture");
    storage.info.mockResolvedValue({ data: { ...result.data, ...patch }, error: null });
    await expect(
      curation.updateTheme(id, { ...write(upload.path), imageUploadToken: upload.token }),
    ).rejects.toThrow(message);
    expect(current.image).toBe("old.webp");
    expect(storage.remove).not.toHaveBeenCalled();
  });
});

describe("image persistence and cleanup", () => {
  it("checks the upload, saves its reference, then deletes the old custom image", async () => {
    const upload = await sign();
    const stored = await curation.updateTheme(id, {
      ...write(upload.path),
      imageUploadToken: upload.token,
    });
    expect(stored.image).toBe(upload.path);
    expect(events).toEqual(["verify-upload", "database", "delete"]);
    expect(storage.remove).toHaveBeenCalledWith(["old.webp"]);
  });
  it("preserves the previous image on database failure", async () => {
    const upload = await sign();
    repository.updateTheme.mockRejectedValue(new Error("database offline"));
    await expect(
      curation.updateTheme(id, { ...write(upload.path), imageUploadToken: upload.token }),
    ).rejects.toThrow("database offline");
    expect(current.image).toBe("old.webp");
    expect(storage.remove).not.toHaveBeenCalled();
  });
  it("preserves the winning image when another editor replaces it during a save", async () => {
    const upload = await sign();
    repository.updateTheme.mockImplementation(async () => {
      current.image = "winner.webp";
      throw new ConflictException();
    });
    await expect(
      curation.updateTheme(id, { ...write(upload.path), imageUploadToken: upload.token }),
    ).rejects.toThrow(ConflictException);
    expect(current.image).toBe("winner.webp");
    expect(storage.remove).not.toHaveBeenCalled();
  });
  it("keeps the saved replacement and returns a working cleanup retry after Storage failure", async () => {
    const upload = await sign();
    storage.remove.mockResolvedValueOnce({ error: new Error("offline") });
    const stored = await curation.updateTheme(id, {
      ...write(upload.path),
      imageUploadToken: upload.token,
    });
    expect(stored.image).toBe(upload.path);
    expect(stored.cleanupTokens).toHaveLength(1);
    await images.cleanup(stored.cleanupTokens?.[0] ?? "");
    expect(storage.remove).toHaveBeenCalledTimes(2);
  });
  it("also offers cleanup after a network interruption", async () => {
    storage.remove.mockRejectedValue(new TypeError("fetch failed"));
    const stored = await resetImage("old.webp");
    expect(stored.image).toBe(DEFAULT_THEME_IMAGE);
    expect(stored.cleanupTokens).toHaveLength(1);
  });
  it("resets immediately and deletes only after the default reference is saved", async () => {
    expect((await resetImage("old.webp")).image).toBe(DEFAULT_THEME_IMAGE);
    expect(events).toEqual(["database", "delete"]);
  });
  it("preserves a custom image when resetting fails in the database", async () => {
    repository.updateTheme.mockRejectedValue(new Error("offline"));
    await expect(resetImage("old.webp")).rejects.toThrow("offline");
    expect(current.image).toBe("old.webp");
    expect(storage.remove).not.toHaveBeenCalled();
  });
  it("never deletes default.webp on replacement, reset, or cleanup", async () => {
    current.image = DEFAULT_THEME_IMAGE;
    await expect(resetImage(DEFAULT_THEME_IMAGE)).rejects.toThrow("déjà");
    const upload = await sign();
    await curation.updateTheme(id, { ...write(upload.path), imageUploadToken: upload.token });
    await expect(images.cleanup(upload.token)).rejects.toThrow("ne peut pas");
    expect(storage.remove).not.toHaveBeenCalled();
  });
  it("can delete a custom image belonging to a theme whose slug is default", async () => {
    current.image = `${id}/version/default.webp`;
    await resetImage(current.image);
    expect(storage.remove).toHaveBeenCalledWith([`${id}/version/default.webp`]);
  });
  it("never deletes a custom image still referenced by a theme", async () => {
    const upload = await sign();
    await expect(images.cleanup(upload.token)).rejects.toThrow("encore utilisée");
    expect(storage.remove).not.toHaveBeenCalled();
  });
  it("creates themes with the fallback without any storage write", async () => {
    const stored = await curation.createTheme({
      name: "New",
      categoryId,
      image: DEFAULT_THEME_IMAGE,
      wideImage: null,
    });
    expect(stored.image).toBe(DEFAULT_THEME_IMAGE);
    expect(stored.wideImage).toBeNull();
    expect(storage.remove).not.toHaveBeenCalled();
    expect(storage.info).not.toHaveBeenCalled();
  });
});

describe("wide image slot", () => {
  it("signs a -wide.webp path under the immutable slug of the theme folder", async () => {
    const upload = await signWide();
    expect(upload.path).toMatch(new RegExp(`^${id}/[a-f0-9-]{36}/les-simpson-wide.webp$`));
    expect(storage.createSignedUploadUrl.mock.calls[0]).toEqual([upload.path]);
  });
  it.each([
    [null, "stale.webp"],
    ["current-wide.webp", null],
  ])(
    "refuses signing when the stored Wide Image is %j but %j was expected",
    async (stored, expected) => {
      current.wideImage = stored;
      await expect(
        images.createUploadUrl({
          slot: ThemeImageSlotEnum.WIDE_IMAGE,
          themeId: id,
          name: "Les Simpson",
          expectedImage: expected,
        }),
      ).rejects.toThrow(ConflictException);
      expect(storage.createSignedUploadUrl).not.toHaveBeenCalled();
    },
  );
  it("authorizes a fresh Wide Image upload after checking its Storage metadata", async () => {
    const upload = await signWide();
    await expect(images.authorize(writeWide(upload), current)).resolves.toBe(id);
    expect(storage.info).toHaveBeenCalledWith(upload.path);
  });
  it("needs no authorization for a Theme that keeps having no Wide Image", async () => {
    await expect(images.authorize(write(), current)).resolves.toBeUndefined();
    expect(storage.info).not.toHaveBeenCalled();
  });
  it("rejects a Wide Image token used for the image slot", async () => {
    const upload = await signWide();
    await expect(
      images.authorize({ ...write(upload.path), imageUploadToken: upload.token }, current),
    ).rejects.toThrow("plus valide");
  });
  it("rejects an image token used for the Wide Image slot", async () => {
    const upload = await sign();
    await expect(images.authorize(writeWide(upload), current)).rejects.toThrow("plus valide");
  });
  it("rejects an expired Wide Image authorization", async () => {
    const upload = await signWide();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 3 * 60 * 60 * 1000);
    await expect(images.authorize(writeWide(upload), current)).rejects.toThrow("plus valide");
    vi.restoreAllMocks();
  });
  it("rejects a Wide Image authorization bound to another Theme", async () => {
    const upload = await signWide();
    const other = Object.assign(new ThemeEntity(), current, {
      id: "5c2e0d3a-0000-4000-8000-000000000002",
    });
    await expect(images.authorize(writeWide(upload), other)).rejects.toThrow("plus valide");
  });
  it("rejects a Wide Image authorization bound to a previous Wide Image since replaced", async () => {
    const upload = await signWide();
    current.wideImage = "winner-wide.webp";
    await expect(images.authorize(writeWide(upload), current)).rejects.toThrow("plus valide");
  });
  it.each([
    [{ contentType: "image/jpeg", size: 100 }, "format WebP"],
    [{ size: 2 * 1024 * 1024 + 1 }, "dépasse 2 Mo"],
    [{ size: 0 }, "vide"],
  ])("refuses invalid stored Wide Image info %j", async (patch, message) => {
    const upload = await signWide();
    const result = await storage.info(upload.path);
    if (!result.data) throw new Error("Missing test fixture");
    storage.info.mockResolvedValue({ data: { ...result.data, ...patch }, error: null });
    await expect(images.authorize(writeWide(upload), current)).rejects.toThrow(message);
  });
  it("authorizes both images of a new Theme when they share the id it will be born with", async () => {
    const first = await images.createUploadUrl({
      slot: ThemeImageSlotEnum.IMAGE,
      name: "Été",
      expectedImage: DEFAULT_THEME_IMAGE,
    });
    const newThemeId = first.path.split("/")[0];
    const second = await images.createUploadUrl({
      slot: ThemeImageSlotEnum.WIDE_IMAGE,
      newThemeId,
      name: "Été",
      expectedImage: null,
    });
    expect(second.path).toMatch(new RegExp(`^${newThemeId}/[a-f0-9-]{36}/ete-wide.webp$`));
    const theme = {
      name: "Été",
      categoryId,
      image: first.path,
      imageUploadToken: first.token,
      wideImage: second.path,
      wideImageUploadToken: second.token,
    };
    await expect(images.authorize(theme)).resolves.toBe(newThemeId);
  });
  it("refuses the two images of a new Theme minted in different folders", async () => {
    const input = { name: "Été", expectedImage: null } as const;
    const first = await images.createUploadUrl({
      ...input,
      slot: ThemeImageSlotEnum.IMAGE,
      expectedImage: DEFAULT_THEME_IMAGE,
    });
    const second = await images.createUploadUrl({ ...input, slot: ThemeImageSlotEnum.WIDE_IMAGE });
    const theme = {
      name: "Été",
      categoryId,
      image: first.path,
      imageUploadToken: first.token,
      wideImage: second.path,
      wideImageUploadToken: second.token,
    };
    await expect(images.authorize(theme)).rejects.toThrow("même thème");
  });
  it("refuses to mint a new Theme's folder under the id of an existing Theme", async () => {
    await expect(
      images.createUploadUrl({
        slot: ThemeImageSlotEnum.WIDE_IMAGE,
        newThemeId: id,
        name: "Été",
        expectedImage: null,
      }),
    ).rejects.toThrow(ConflictException);
    expect(storage.createSignedUploadUrl).not.toHaveBeenCalled();
  });
  it("never deletes a path any Theme still holds as its Wide Image", async () => {
    const upload = await signWide();
    current.wideImage = upload.path;
    const replaced = Object.assign(new ThemeEntity(), current, { wideImage: "new-wide.webp" });
    const token = await images.cleanupAfterSave(
      ThemeImageSlotEnum.WIDE_IMAGE,
      replaced,
      upload.path,
    );
    expect(token).toBeTypeOf("string");
    await expect(images.cleanup(token ?? "")).rejects.toThrow("encore utilisée");
    expect(storage.remove).not.toHaveBeenCalled();
  });
  it("deletes the replaced Wide Image once no Theme references it", async () => {
    const replaced = Object.assign(new ThemeEntity(), current, { wideImage: "new-wide.webp" });
    await expect(
      images.cleanupAfterSave(ThemeImageSlotEnum.WIDE_IMAGE, replaced, "old-wide.webp"),
    ).resolves.toBeUndefined();
    expect(storage.remove).toHaveBeenCalledWith(["old-wide.webp"]);
  });
  it("returns a cleanup token carrying the Wide Image slot when the removal fails", async () => {
    storage.remove.mockResolvedValueOnce({ error: new Error("offline") });
    const token = await images.cleanupAfterSave(
      ThemeImageSlotEnum.WIDE_IMAGE,
      current,
      "old-wide.webp",
    );
    expect(slotOf(token ?? "")).toBe(ThemeImageSlotEnum.WIDE_IMAGE);
    await images.cleanup(token ?? "");
    expect(storage.remove).toHaveBeenCalledTimes(2);
  });
  it("has nothing to clean up when the Theme had no Wide Image before", async () => {
    await expect(
      images.cleanupAfterSave(ThemeImageSlotEnum.WIDE_IMAGE, current, null),
    ).resolves.toBeUndefined();
    expect(storage.remove).not.toHaveBeenCalled();
  });
  it("refuses a cleanup with no previous Wide Image to delete", async () => {
    const upload = await signWide();
    await expect(images.cleanup(upload.token)).rejects.toThrow("Aucune ancienne image");
    expect(storage.remove).not.toHaveBeenCalled();
  });
});
