import { describe, expect, it } from "vitest";
import { freeThemeObjectName } from "../utils/free-theme-object-name";

describe("freeThemeObjectName", () => {
  it.each([
    ["chat", []],
    ["Chat Noir ", ["chat", "chat noir"]],
    ["chat", ["chat-2", "chaton"]],
    ["château", ["chateau"]],
  ])("keeps the free name %o as typed when %o are taken", (name, takenNames) => {
    expect(freeThemeObjectName(name, takenNames)).toBe(name);
  });

  it.each([
    ["chat", ["chat"], "chat-2"],
    ["chat", ["chat", "chat-2"], "chat-3"],
    ["chat", ["chat-3", "chat"], "chat-2"],
    ["chat-2", ["chat", "chat-2"], "chat-2-2"],
  ])("gives %o, with %o taken, the first free number: %o", (name, takenNames, freeName) => {
    expect(freeThemeObjectName(name, takenNames)).toBe(freeName);
  });

  it.each([
    ["Chat", ["chat"], "Chat-2"],
    ["chat", ["CHAT", "Chat-2"], "chat-3"],
  ])(
    "ignores case yet keeps the typed one: %o, with %o taken, gives %o",
    (name, takenNames, freeName) => {
      expect(freeThemeObjectName(name, takenNames)).toBe(freeName);
    },
  );

  it("sees one name in the composed and decomposed spellings of an accent", () => {
    const composed = "château".normalize("NFC");
    const decomposed = "château".normalize("NFD");

    expect(freeThemeObjectName(decomposed, [composed])).toBe(`${decomposed}-2`);
  });
});
