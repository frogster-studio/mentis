import { describe, expect, it } from "vitest";

import { sortThemeObjects } from "./sort-theme-objects";
import type { ThemeObject } from "./types";

const themeObject = (name: string): ThemeObject => ({
  id: "7b4e0d3a-0000-4000-8000-000000000001",
  name,
  imageUrl: "https://project.supabase.co/storage/v1/object/public/theme-objects/a.webp",
});

const sortedNames = (names: string[]) =>
  sortThemeObjects(names.map(themeObject)).map(({ name }) => name);

describe("sortThemeObjects", () => {
  it("ignores accents and case", () => {
    expect(sortedNames(["zèbre", "Étoile", "fusée", "abeille", "eau", "Écharpe"])).toEqual([
      "abeille",
      "eau",
      "Écharpe",
      "Étoile",
      "fusée",
      "zèbre",
    ]);
  });

  it("puts a bare name first, then its suffixes by number", () => {
    expect(sortedNames(["chat-10", "Chat-2", "château", "chat", "chat-3"])).toEqual([
      "chat",
      "Chat-2",
      "chat-3",
      "chat-10",
      "château",
    ]);
  });

  it("orders names that differ by their accents alone the same way whatever the input", () => {
    expect(sortedNames(["pêche", "peche"])).toEqual(sortedNames(["peche", "pêche"]));
  });

  it("leaves the given list as it was", () => {
    const themeObjects = [themeObject("chat"), themeObject("abeille")];
    sortThemeObjects(themeObjects);
    expect(themeObjects.map(({ name }) => name)).toEqual(["chat", "abeille"]);
  });
});
