import { findQueryWords, readQueryWords } from "./search-words";
import type { ThemeObject } from "./types";

export function searchThemeObjects(query: string, themeObjects: ThemeObject[]): ThemeObject[] {
  const queryWords = readQueryWords(query);
  return themeObjects.filter(({ name }) =>
    findQueryWords(queryWords, name).every((wordFinds) => wordFinds.length > 0),
  );
}
