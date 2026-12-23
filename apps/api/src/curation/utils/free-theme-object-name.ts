const FIRST_SUFFIX = 2;

// macOS hands over decomposed accents, so one visible name can arrive under two spellings.
const nameKey = (name: string): string => name.normalize("NFC").toLowerCase();

export const freeThemeObjectName = (name: string, takenNames: readonly string[]): string => {
  const takenKeys = new Set(takenNames.map(nameKey));
  let freeName = name;
  for (let suffix = FIRST_SUFFIX; takenKeys.has(nameKey(freeName)); suffix++) {
    freeName = `${name}-${suffix}`;
  }
  return freeName;
};
