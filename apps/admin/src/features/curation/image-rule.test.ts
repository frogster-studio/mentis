import { describe, expect, it } from "vitest";
import {
  type ImageRule,
  imageRuleError,
  selectedImageError,
  THEME_IMAGE_RULE,
  WIDE_IMAGE_RULE,
} from "./image-rule";
import { extended, lossless, lossy, webpFile } from "./webp-fixtures";

const FORMAT = "L’image doit être un fichier WebP.";
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...new Uint8Array(32)]);
const jpg = new Uint8Array([255, 216, 255, ...new Uint8Array(37)]);
const candidate = (header: Uint8Array, name = "photo.webp", type = "image/webp") => ({
  name,
  type,
  size: header.length,
  header,
});

describe.each([
  ["Theme Image", THEME_IMAGE_RULE],
  ["Wide Image", WIDE_IMAGE_RULE],
])("the %s rule", (_, rule: ImageRule) => {
  const fitting = () => lossy(rule.width, rule.height);

  it.each([
    ["lossy", lossy(rule.width, rule.height)],
    ["lossless", lossless(rule.width, rule.height)],
    ["extended", extended(rule.width, rule.height)],
  ])("accepts a static WebP at its own dimensions, %s", (_, header) =>
    expect(imageRuleError(candidate(header), rule)).toBeNull(),
  );

  it("accepts an upper-case extension and a browser that sends no MIME type", () => {
    expect(imageRuleError(candidate(fitting(), "PHOTO.WEBP"), rule)).toBeNull();
    expect(imageRuleError(candidate(fitting(), "photo.webp", ""), rule)).toBeNull();
  });

  it.each([
    ["a JPG", () => candidate(jpg, "photo.jpg", "image/jpeg")],
    ["a PNG", () => candidate(png, "photo.png", "image/png")],
    ["a PNG named .webp", () => candidate(png, "photo.webp", "image/webp")],
    ["a WebP named .png", () => candidate(fitting(), "photo.png", "image/png")],
    ["a WebP typed image/png", () => candidate(fitting(), "photo.webp", "image/png")],
    ["a WebP without extension", () => candidate(fitting(), "photo", "image/webp")],
  ])("refuses %s as not WebP", (_, image) => expect(imageRuleError(image(), rule)).toBe(FORMAT));

  it("refuses an animated WebP", () =>
    expect(imageRuleError(candidate(extended(rule.width, rule.height, 0x02)), rule)).toBe(
      "L’image ne doit pas être animée.",
    ));

  it.each([
    ["a truncated header", () => fitting().slice(0, 16)],
    ["a VP8 chunk without start code", () => fitting().fill(0, 23, 26)],
    ["an unknown chunk", () => Object.assign(fitting(), { 12: 0x41 })],
  ])("reports %s as unreadable", (_, header) =>
    expect(imageRuleError(candidate(header()), rule)).toBe(
      "Impossible de lire cette image. Choisissez un autre fichier.",
    ),
  );
});

describe("the Theme Image rule", () => {
  it.each([
    [749, 1024],
    [750, 1025],
    [1024, 750],
    [1500, 2048],
    [1600, 900],
  ])("refuses a static %i × %i WebP", (width, height) =>
    expect(imageRuleError(candidate(lossless(width, height)), THEME_IMAGE_RULE)).toBe(
      "L’image doit mesurer 750 × 1024 px.",
    ),
  );

  it("accepts 204 800 bytes and refuses 204 801", () => {
    const image = candidate(lossy(750, 1024));
    expect(imageRuleError({ ...image, size: 204_800 }, THEME_IMAGE_RULE)).toBeNull();
    expect(imageRuleError({ ...image, size: 204_801 }, THEME_IMAGE_RULE)).toBe(
      "L’image dépasse 200 Ko.",
    );
  });
});

describe("the Wide Image rule", () => {
  it.each([
    [1599, 900],
    [1600, 901],
    [900, 1600],
    [750, 1024],
  ])("refuses a static %i × %i WebP", (width, height) =>
    expect(imageRuleError(candidate(lossless(width, height)), WIDE_IMAGE_RULE)).toBe(
      "L’image doit mesurer 1600 × 900 px.",
    ),
  );

  it("accepts 409 600 bytes and refuses 409 601", () => {
    const image = candidate(lossy(1600, 900));
    expect(imageRuleError({ ...image, size: 409_600 }, WIDE_IMAGE_RULE)).toBeNull();
    expect(imageRuleError({ ...image, size: 409_601 }, WIDE_IMAGE_RULE)).toBe(
      "L’image dépasse 400 Ko.",
    );
  });
});

describe("a selection of files", () => {
  it("accepts one valid file at exactly its rule's maximum", async () => {
    expect(
      await selectedImageError([webpFile(lossy(750, 1024), 204_800)], THEME_IMAGE_RULE),
    ).toBeNull();
    expect(
      await selectedImageError([webpFile(lossy(1600, 900), 409_600)], WIDE_IMAGE_RULE),
    ).toBeNull();
  });

  it("reads the size of the whole file, not of its header", async () =>
    expect(await selectedImageError([webpFile(lossy(1600, 900), 409_601)], WIDE_IMAGE_RULE)).toBe(
      "L’image dépasse 400 Ko.",
    ));

  it("measures the file against the rule it is given", async () =>
    expect(await selectedImageError([webpFile(lossy(750, 1024))], WIDE_IMAGE_RULE)).toBe(
      "L’image doit mesurer 1600 × 900 px.",
    ));

  it("refuses several files", async () => {
    const file = webpFile(lossy(750, 1024));
    expect(await selectedImageError([file, file], THEME_IMAGE_RULE)).toBe(
      "Choisissez une seule image à la fois.",
    );
  });

  it("applies the rule to the file's own bytes", async () =>
    expect(
      await selectedImageError(
        [new File([png], "photo.webp", { type: "image/webp" })],
        THEME_IMAGE_RULE,
      ),
    ).toBe(FORMAT));
});
