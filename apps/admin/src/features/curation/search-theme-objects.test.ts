import { describe, expect, it } from "vitest";

import { searchThemeObjects } from "./search-theme-objects";
import type { ThemeObject } from "./types";

const themeObject = (name: string): ThemeObject => ({
  id: "7b4e0d3a-0000-4000-8000-000000000001",
  name,
  imageUrl: "https://project.supabase.co/storage/v1/object/public/theme-objects/a.webp",
});

const THEME_OBJECTS = ["Bretzel alsacien", "Fusée", "bretzel-2"].map(themeObject);

const foundNames = (query: string) =>
  searchThemeObjects(query, THEME_OBJECTS).map(({ name }) => name);

describe("searchThemeObjects", () => {
  it.each(["", "   ", "?"])(
    "keeps every Theme Object in its order for the wordless query %j",
    (query) => {
      expect(searchThemeObjects(query, THEME_OBJECTS)).toEqual(THEME_OBJECTS);
    },
  );

  it("finds a word of the name whatever its case and accents, by its beginning", () => {
    expect(foundNames("FUSE")).toEqual(["Fusée"]);
    expect(foundNames("bretz")).toEqual(["Bretzel alsacien", "bretzel-2"]);
    expect(foundNames("retzel")).toEqual([]);
  });

  it("requires every query word", () => {
    expect(foundNames("alsacien bretzel")).toEqual(["Bretzel alsacien"]);
    expect(foundNames("bretzel fusée")).toEqual([]);
  });
});
