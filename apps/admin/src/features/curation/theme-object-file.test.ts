import { describe, expect, it } from "vitest";

import { themeObjectFileError, themeObjectNameOf } from "./theme-object-file";
import { extended, lossless, lossy, webpFile } from "./webp-fixtures";

const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...new Uint8Array(32)]);
const named = (name: string) => webpFile(lossy(64, 64), undefined, name);

describe("themeObjectNameOf", () => {
  it.each([
    ["Bretzel alsacien.webp", "Bretzel alsacien"],
    ["CHAT.WEBP", "CHAT"],
    ["chat.webp.webp", "chat.webp"],
    [" chat v1.2 .webp", " chat v1.2 "],
  ])("reads %j as %j", (fileName, name) => {
    expect(themeObjectNameOf(named(fileName))).toBe(name);
  });
});

describe("themeObjectFileError", () => {
  it.each([
    ["a tiny lossy", lossy(1, 1)],
    ["a wide lossless", lossless(4000, 300)],
    ["a tall extended", extended(300, 5000)],
  ])("accepts %s static WebP", async (_, bytes) => {
    expect(await themeObjectFileError(webpFile(bytes))).toBeNull();
  });

  it.each([
    ["a PNG", new File([png], "photo.png", { type: "image/png" })],
    ["a PNG named .webp", new File([png], "photo.webp", { type: "image/webp" })],
  ])("refuses %s", async (_, file) => {
    expect(await themeObjectFileError(file)).toBe("L’image doit être un fichier WebP.");
  });

  it("refuses an animated WebP", async () => {
    expect(await themeObjectFileError(webpFile(extended(64, 64, 0x02)))).toBe(
      "L’image ne doit pas être animée.",
    );
  });

  it("refuses a file it cannot read", async () => {
    const unreadable = webpFile(lossy(64, 64));
    unreadable.slice = () => {
      throw new Error("gone");
    };
    expect(await themeObjectFileError(unreadable)).toBe(
      "Impossible de lire cette image. Choisissez un autre fichier.",
    );
  });

  it("accepts 4 194 304 bytes and refuses 4 194 305", async () => {
    expect(await themeObjectFileError(webpFile(lossy(64, 64), 4_194_304))).toBeNull();
    expect(await themeObjectFileError(webpFile(lossy(64, 64), 4_194_305))).toBe(
      "L’image dépasse 4 Mo.",
    );
  });

  it("accepts a name of 200 characters without its extension and refuses 201", async () => {
    expect(await themeObjectFileError(named(`${"a".repeat(200)}.webp`))).toBeNull();
    expect(await themeObjectFileError(named(`${"a".repeat(201)}.webp`))).toBe(
      "Le nom de l’image dépasse 200 caractères.",
    );
  });
});
