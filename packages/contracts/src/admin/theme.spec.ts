import { describe, expect, it } from "vitest";
import { ThemeImageSlotEnum } from "../enums";
import {
  adminThemeImageResetSchema,
  adminThemeImageUploadResponseSchema,
  adminThemeImageUploadSchema,
  adminThemeListResponseSchema,
  adminThemeResponseSchema,
  adminThemeStagingSchema,
  adminThemeWriteSchema,
} from "./theme";

const CATEGORY_ID = "3f1d0d3a-0000-4000-8000-000000000001";
const CHAT = "8d5f0d3a-0000-4000-8000-000000000001";
const CHIEN = "8d5f0d3a-0000-4000-8000-000000000002";

const theme = {
  id: "5c2e0d3a-0000-4000-8000-000000000001",
  name: "Les Simpson",
  categoryId: CATEGORY_ID,
  image: "les-simpson.webp",
  wideImage: null,
  published: true,
  objectIds: [CHAT],
};

const listed = { ...theme, questionCount: 24, readyQuestionCount: 20 };

describe("adminThemeResponseSchema", () => {
  it("carries the staging flag and the stored image path", () => {
    expect(adminThemeResponseSchema.parse(theme)).toEqual(theme);
  });

  it("carries the stored Wide Image path", () => {
    const wide = { ...theme, wideImage: "theme/upload/les-simpson-wide.webp" };
    expect(adminThemeResponseSchema.parse(wide)).toEqual(wide);
  });

  it("refuses a Theme whose Wide Image is absent rather than null", () => {
    const { wideImage: _dropped, ...absent } = theme;
    expect(adminThemeResponseSchema.safeParse(absent).success).toBe(false);
  });

  it("carries a Theme without any Theme Object", () => {
    const bare = { ...theme, objectIds: [] };
    expect(adminThemeResponseSchema.parse(bare)).toEqual(bare);
  });

  it("refuses a Theme whose Theme Objects are absent rather than empty", () => {
    const { objectIds: _dropped, ...absent } = theme;
    expect(adminThemeResponseSchema.safeParse(absent).success).toBe(false);
  });

  it("holds back the slug a write never authored", () => {
    expect(adminThemeResponseSchema.parse({ ...theme, slug: "les-simpson" })).toEqual(theme);
  });
});

describe("adminThemeListResponseSchema", () => {
  it("carries the staging flag and both Question counts", () => {
    expect(adminThemeListResponseSchema.parse([listed])).toEqual([listed]);
  });

  it("accepts a Theme no Question hangs under", () => {
    const empty = { ...listed, questionCount: 0, readyQuestionCount: 0 };
    expect(adminThemeListResponseSchema.parse([empty])).toEqual([empty]);
  });

  it.each(["questionCount", "readyQuestionCount"] as const)("rejects a negative %s", (field) => {
    expect(adminThemeListResponseSchema.safeParse([{ ...listed, [field]: -1 }]).success).toBe(
      false,
    );
  });

  it("rejects a Theme without its Category", () => {
    const { categoryId: _dropped, ...orphan } = listed;
    expect(adminThemeListResponseSchema.safeParse([orphan]).success).toBe(false);
  });
});

const write = {
  name: "Les Simpson",
  categoryId: CATEGORY_ID,
  image: "les-simpson.webp",
  wideImage: null,
};

describe("adminThemeWriteSchema", () => {
  it("keeps the Theme the Editor authored, trimmed", () => {
    expect(adminThemeWriteSchema.parse({ ...write, name: "  Les Simpson  " })).toEqual(write);
  });

  it("never carries a slug: it is derived from the name, never authored", () => {
    expect(adminThemeWriteSchema.parse({ ...write, slug: "les-simpsons" })).toEqual(write);
  });

  it("never carries Published: staging is a switch of its own, not an authoring field", () => {
    expect(adminThemeWriteSchema.parse({ ...write, published: true })).toEqual(write);
  });

  it.each([
    ["a blank name", { name: "   " }],
    ["a blank image path", { image: "  " }],
    ["no Category", { categoryId: "" }],
    ["a Category slug where a uuid belongs", { categoryId: "television" }],
  ])("refuses a Theme with %s", (_case, incomplete) => {
    expect(adminThemeWriteSchema.safeParse({ ...write, ...incomplete }).success).toBe(false);
  });
});

describe("adminThemeStagingSchema", () => {
  it("carries the switch alone", () => {
    expect(adminThemeStagingSchema.parse({ published: true })).toEqual({ published: true });
  });

  it("ignores the authoring fields staging never touches", () => {
    expect(adminThemeStagingSchema.parse({ published: false, ...write })).toEqual({
      published: false,
    });
  });

  it.each([{}, { published: "true" }, { published: null }])("rejects %o", (staging) => {
    expect(adminThemeStagingSchema.safeParse(staging).success).toBe(false);
  });
});

const upload = {
  token: "signed-image-authorization",
  path: "5c2e0d3a-0000-4000-8000-000000000001.webp",
  signedUrl: "https://stub.supabase.co/storage/v1/object/upload/sign/theme-images/a.webp?token=x",
};

describe("adminThemeImageUploadResponseSchema", () => {
  it("carries the bucket path the Theme will store and the URL the browser PUTs to", () => {
    expect(adminThemeImageUploadResponseSchema.parse(upload)).toEqual(upload);
  });

  it.each([
    ["a pathless mint", { path: "" }],
    ["a signed URL that is no URL", { signedUrl: "theme-images/a.webp" }],
  ])("rejects %s", (_case, broken) => {
    expect(adminThemeImageUploadResponseSchema.safeParse({ ...upload, ...broken }).success).toBe(
      false,
    );
  });
});

describe("theme image defaults", () => {
  it("uses default.webp when a new theme has no custom image", () => {
    expect(adminThemeWriteSchema.parse({ name: "New theme", categoryId: CATEGORY_ID }).image).toBe(
      "default.webp",
    );
  });
  it("carries a cleanup token per image whose deletion failed after the save", () => {
    expect(
      adminThemeResponseSchema.parse({ ...theme, cleanupTokens: ["retry", "retry-wide"] })
        .cleanupTokens,
    ).toEqual(["retry", "retry-wide"]);
  });
});

describe("wide image write", () => {
  it("is born without a Wide Image when the write names none", () => {
    expect(
      adminThemeWriteSchema.parse({ name: "New theme", categoryId: CATEGORY_ID }).wideImage,
    ).toBeNull();
  });
  it("carries the Wide Image path, its expected predecessor and its upload token", () => {
    const wide = {
      ...write,
      wideImage: "theme/upload/les-simpson-wide.webp",
      expectedWideImage: null,
      wideImageUploadToken: "signed",
    };
    expect(adminThemeWriteSchema.parse(wide)).toEqual(wide);
  });
  it("refuses a blank Wide Image path", () => {
    expect(adminThemeWriteSchema.safeParse({ ...write, wideImage: "  " }).success).toBe(false);
  });
});

describe("Theme Object associations write", () => {
  it("leaves objectIds undefined when the write names none", () => {
    expect(adminThemeWriteSchema.parse(write).objectIds).toBeUndefined();
  });
  it.each([
    ["an empty list", []],
    ["the chosen Theme Objects", [CHAT, CHIEN]],
  ])("carries %s", (_case, objectIds) => {
    expect(adminThemeWriteSchema.parse({ ...write, objectIds }).objectIds).toEqual(objectIds);
  });
  it.each([
    ["a name where a uuid belongs", ["chat"]],
    ["one bad id among good ones", [CHAT, ""]],
    ["null", null],
  ])("refuses %s", (_case, objectIds) => {
    expect(adminThemeWriteSchema.safeParse({ ...write, objectIds }).success).toBe(false);
  });
});

describe("theme image slot", () => {
  const slotted = { name: "Les Simpson", expectedImage: "les-simpson.webp" };
  it.each([
    ["upload", adminThemeImageUploadSchema],
    ["reset", adminThemeImageResetSchema],
  ])("defaults the %s slot to the Theme Image", (_route, schema) => {
    expect(schema.parse(slotted).slot).toBe(ThemeImageSlotEnum.IMAGE);
  });
  it("signs a Wide Image the Theme does not hold yet", () => {
    expect(
      adminThemeImageUploadSchema.parse({
        ...slotted,
        slot: ThemeImageSlotEnum.WIDE_IMAGE,
        expectedImage: null,
      }),
    ).toEqual({ name: "Les Simpson", slot: ThemeImageSlotEnum.WIDE_IMAGE, expectedImage: null });
  });
  it("refuses a slot no Theme field answers to", () => {
    expect(adminThemeImageUploadSchema.safeParse({ ...slotted, slot: "thumbnail" }).success).toBe(
      false,
    );
  });
});
