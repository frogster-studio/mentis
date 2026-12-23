import type { ThemeObject } from "./types";

// Accents and case only settle otherwise equal names, so the order never depends on the API's.
const frenchAlphabet = new Intl.Collator("fr", { numeric: true });

export function sortThemeObjects(themeObjects: ThemeObject[]): ThemeObject[] {
  return themeObjects.toSorted((left, right) => frenchAlphabet.compare(left.name, right.name));
}
