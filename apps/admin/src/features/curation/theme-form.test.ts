import { describe, expect, it } from "vitest";

import {
  blankThemeForm,
  isThemeFormDirty,
  themeDeleteBlocker,
  themeDeleteConfirmation,
  themePayloadOf,
  toggleObjectId,
  toThemeForm,
} from "./theme-form";

const CATEGORY_ID = "3f1d0d3a-0000-4000-8000-000000000001";
const CHAT_ID = "6d2e0d3a-0000-4000-8000-000000000001";
const ZEBRE_ID = "6d2e0d3a-0000-4000-8000-000000000002";

const theme = {
  id: "5c2e0d3a-0000-4000-8000-000000000001",
  name: "Les Simpson",
  categoryId: CATEGORY_ID,
  image: "les-simpson.webp",
  wideImage: null,
  objectIds: [CHAT_ID, ZEBRE_ID],
  published: false,
  questionCount: 24,
  readyQuestionCount: 20,
};

describe("blankThemeForm", () => {
  it("starts under the Category the columns are showing", () => {
    expect(blankThemeForm(CATEGORY_ID)).toEqual({
      name: "",
      categoryId: CATEGORY_ID,
      image: "default.webp",
      wideImage: null,
      objectIds: [],
    });
  });

  it("starts Categoryless when nothing is selected", () => {
    expect(blankThemeForm(null).categoryId).toBe("");
  });
});

describe("toThemeForm", () => {
  it("loads the authored fields and nothing staging owns", () => {
    expect(toThemeForm(theme)).toEqual({
      name: "Les Simpson",
      categoryId: CATEGORY_ID,
      image: "les-simpson.webp",
      wideImage: null,
      objectIds: [CHAT_ID, ZEBRE_ID],
    });
  });
});

describe("themePayloadOf", () => {
  it("sends the trimmed Theme once name, Category and image are there", () => {
    expect(
      themePayloadOf({
        name: "  Les Simpson  ",
        categoryId: CATEGORY_ID,
        image: "a.webp",
        wideImage: "a-wide.webp",
        objectIds: [CHAT_ID],
      }),
    ).toEqual({
      name: "Les Simpson",
      categoryId: CATEGORY_ID,
      image: "a.webp",
      wideImage: "a-wide.webp",
      objectIds: [CHAT_ID],
    });
  });

  it("refuses a blank form", () => {
    expect(themePayloadOf(blankThemeForm(null))).toBeNull();
  });

  it("refuses a Theme no Category holds", () => {
    expect(themePayloadOf({ ...toThemeForm(theme), categoryId: "" })).toBeNull();
  });

  it("refuses a Theme with no image path", () => {
    expect(themePayloadOf({ ...toThemeForm(theme), image: "  " })).toBeNull();
  });
});

describe("isThemeFormDirty", () => {
  it("stays clean until a field moves", () => {
    const saved = toThemeForm(theme);
    expect(isThemeFormDirty({ ...saved }, saved)).toBe(false);
    expect(isThemeFormDirty({ ...saved, categoryId: "moved" }, saved)).toBe(true);
  });

  it("compares the Theme Objects whatever their order", () => {
    const saved = toThemeForm(theme);
    expect(isThemeFormDirty({ ...saved, objectIds: [ZEBRE_ID, CHAT_ID] }, saved)).toBe(false);
    expect(isThemeFormDirty({ ...saved, objectIds: [CHAT_ID] }, saved)).toBe(true);
    expect(isThemeFormDirty({ ...saved, objectIds: [CHAT_ID, "other"] }, saved)).toBe(true);
  });
});

describe("toggleObjectId", () => {
  it("adds an absent Theme Object and removes a present one", () => {
    expect(toggleObjectId([CHAT_ID], ZEBRE_ID)).toEqual([CHAT_ID, ZEBRE_ID]);
    expect(toggleObjectId([CHAT_ID, ZEBRE_ID], CHAT_ID)).toEqual([ZEBRE_ID]);
  });
});

describe("themeDeleteBlocker", () => {
  it("lets an unpublished Theme go", () => {
    expect(themeDeleteBlocker(false)).toBeNull();
  });

  it("holds back a Theme players are being served", () => {
    expect(themeDeleteBlocker(true)).toBe("Published — unpublish the Theme first.");
  });
});

describe("themeDeleteConfirmation", () => {
  it.each([
    [0, "Delete this Theme for good? It holds no Question."],
    [1, "Delete this Theme for good? Its 1 Question will be deleted with it."],
    [24, "Delete this Theme for good? Its 24 Questions will be deleted with it."],
  ])("states the cascade of %i Questions", (questionCount, confirmation) => {
    expect(themeDeleteConfirmation(questionCount)).toBe(confirmation);
  });
});
