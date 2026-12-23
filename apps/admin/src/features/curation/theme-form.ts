import {
  type AdminThemeResponse,
  type AdminThemeWrite,
  adminThemeWriteSchema,
  DEFAULT_THEME_IMAGE,
} from "@mentis/contracts/admin";

export type ThemeFormState = {
  name: string;
  categoryId: string;
  image: string;
  wideImage: string | null;
  objectIds: string[];
};

export function blankThemeForm(categoryId: string | null): ThemeFormState {
  return {
    name: "",
    categoryId: categoryId ?? "",
    image: DEFAULT_THEME_IMAGE,
    wideImage: null,
    objectIds: [],
  };
}

export function toThemeForm(theme: AdminThemeResponse): ThemeFormState {
  return {
    name: theme.name,
    categoryId: theme.categoryId,
    image: theme.image,
    wideImage: theme.wideImage,
    objectIds: theme.objectIds,
  };
}

// Null until the form is complete, so the same contract decides what the save button may send.
export function themePayloadOf(form: ThemeFormState): AdminThemeWrite | null {
  const parsed = adminThemeWriteSchema.safeParse(form);
  return parsed.success ? parsed.data : null;
}

export function isThemeFormDirty(form: ThemeFormState, saved: ThemeFormState): boolean {
  return (
    form.name !== saved.name ||
    form.categoryId !== saved.categoryId ||
    form.image !== saved.image ||
    !holdsSameObjects(form.objectIds, saved.objectIds)
  );
}

// The API answers the associations in no fixed order.
function holdsSameObjects(objectIds: string[], savedObjectIds: string[]): boolean {
  return (
    objectIds.length === savedObjectIds.length &&
    objectIds.every((id) => savedObjectIds.includes(id))
  );
}

export function toggleObjectId(objectIds: string[], toggledId: string): string[] {
  return objectIds.includes(toggledId)
    ? objectIds.filter((id) => id !== toggledId)
    : [...objectIds, toggledId];
}

// A Published Theme is being served, so it can only be deleted once it is unpublished.
export function themeDeleteBlocker(published: boolean): string | null {
  return published ? "Published — unpublish the Theme first." : null;
}

export function themeDeleteConfirmation(questionCount: number): string {
  const cascade =
    questionCount === 0
      ? "It holds no Question."
      : `Its ${questionCount} Question${questionCount === 1 ? "" : "s"} will be deleted with it.`;
  return `Delete this Theme for good? ${cascade}`;
}
