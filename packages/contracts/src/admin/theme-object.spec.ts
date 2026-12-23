import { describe, expect, it } from "vitest";
import {
  adminThemeObjectImportQuerySchema,
  adminThemeObjectListResponseSchema,
  adminThemeObjectResponseSchema,
} from "./theme-object";

const id = "8d5f0d3a-0000-4000-8000-000000000001";
const image = `${id}.webp`;
const imageUrl = `https://stub.supabase.co/storage/v1/object/public/theme-objects/${image}`;
const themeObject = { id, name: "chat", imageUrl };

describe("adminThemeObjectImportQuerySchema", () => {
  it("keeps the name as typed, its case and its spaces included", () => {
    const name = " Tour Eiffel (nuit) ";
    expect(adminThemeObjectImportQuerySchema.parse({ name })).toEqual({ name });
  });

  it("takes a name of exactly 200 characters", () => {
    const name = "a".repeat(200);
    expect(adminThemeObjectImportQuerySchema.parse({ name })).toEqual({ name });
  });

  it.each([
    ["no name at all", {}],
    ["an empty name", { name: "" }],
    ["a name of 201 characters", { name: "a".repeat(201) }],
    ["a name given twice", { name: ["chat", "chien"] }],
  ])("refuses %s", (_case, query) => {
    expect(adminThemeObjectImportQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe("adminThemeObjectResponseSchema", () => {
  it("carries the id, the name and the image URL, holding the stored row back", () => {
    const stored = { ...themeObject, image, createdAt: new Date(), updatedAt: new Date() };
    expect(adminThemeObjectResponseSchema.parse(stored)).toEqual(themeObject);
  });

  it("carries a name its suffix pushed past the import limit", () => {
    const suffixed = { ...themeObject, name: `${"a".repeat(200)}-2` };
    expect(adminThemeObjectResponseSchema.parse(suffixed)).toEqual(suffixed);
  });

  it("refuses an image that is a bare path", () => {
    expect(
      adminThemeObjectResponseSchema.safeParse({ ...themeObject, imageUrl: image }).success,
    ).toBe(false);
  });
});

describe("adminThemeObjectListResponseSchema", () => {
  it.each([
    ["every Theme Object", [themeObject, { ...themeObject, name: "chat-2" }]],
    ["no Theme Object", []],
  ])("carries %s", (_case, listed) => {
    expect(adminThemeObjectListResponseSchema.parse(listed)).toEqual(listed);
  });
});
