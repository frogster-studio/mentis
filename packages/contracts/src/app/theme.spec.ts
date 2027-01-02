import { describe, expect, it } from "vitest";
import { appCategorySchema, appThemeListResponseSchema } from "./theme";

const category = {
  id: "nature",
  name: "Nature",
  color: "#2e7d32",
  secondaryColor: "#e8f5e9",
  icon: "park",
};

const theme = {
  id: "chocolats",
  slug: "chocolats-du-monde",
  name: "Chocolats",
  imageUrl: "https://cdn.example.com/storage/v1/object/public/theme-images/chocolats.webp",
  wideImageUrl: "https://cdn.example.com/storage/v1/object/public/theme-images/chocolats-wide.webp",
  questionCount: 12,
  category,
};

describe("appCategorySchema", () => {
  it("accepts a lowercase six-digit hex color", () => {
    expect(appCategorySchema.parse(category)).toEqual(category);
  });

  it.each(["#2E7D32", "#2e7d3", "#2e7d322", "2e7d32", "rebeccapurple", ""])(
    "rejects the color %s",
    (color) => {
      expect(appCategorySchema.safeParse({ ...category, color }).success).toBe(false);
    },
  );

  it.each(["#E8F5E9", "#e8f5e", "e8f5e9", "mintcream", ""])(
    "rejects the secondary color %s",
    (secondaryColor) => {
      expect(appCategorySchema.safeParse({ ...category, secondaryColor }).success).toBe(false);
    },
  );

  it("rejects a Category whose secondary color never travelled", () => {
    const { secondaryColor: _dropped, ...withoutSecondaryColor } = category;
    expect(appCategorySchema.safeParse(withoutSecondaryColor).success).toBe(false);
  });

  it("rejects a blank icon", () => {
    expect(appCategorySchema.safeParse({ ...category, icon: "" }).success).toBe(false);
  });
});

describe("appThemeListResponseSchema", () => {
  it("carries the image URL and the embedded Category", () => {
    expect(appThemeListResponseSchema.parse([theme])).toEqual([theme]);
  });

  it("rejects a theme without its Category", () => {
    const { category: _dropped, ...withoutCategory } = theme;
    expect(appThemeListResponseSchema.safeParse([withoutCategory]).success).toBe(false);
  });

  it("rejects a theme whose slug never travelled", () => {
    const { slug: _dropped, ...withoutSlug } = theme;
    expect(appThemeListResponseSchema.safeParse([withoutSlug]).success).toBe(false);
  });

  it("carries a null Wide Image URL for a Theme without a Wide Image", () => {
    const withoutWideImage = { ...theme, wideImageUrl: null };
    expect(appThemeListResponseSchema.parse([withoutWideImage])).toEqual([withoutWideImage]);
  });

  it("rejects a theme whose Wide Image URL never travelled", () => {
    const { wideImageUrl: _dropped, ...withoutWideImageUrl } = theme;
    expect(appThemeListResponseSchema.safeParse([withoutWideImageUrl]).success).toBe(false);
  });

  it("rejects a Wide Image path where a full URL belongs", () => {
    expect(
      appThemeListResponseSchema.safeParse([{ ...theme, wideImageUrl: "chocolats-wide.webp" }])
        .success,
    ).toBe(false);
  });

  it("rejects an image path where a full URL belongs", () => {
    expect(
      appThemeListResponseSchema.safeParse([{ ...theme, imageUrl: "chocolats.webp" }]).success,
    ).toBe(false);
  });
});
