import {
  type AdminThemeImageUpload,
  type AdminThemeImageUploadResponse,
  type AdminThemeResponse,
  type AdminThemeWrite,
  adminThemeImageCleanupResponseSchema,
  adminThemeImageUploadResponseSchema,
  adminThemeListResponseSchema,
  adminThemeResponseSchema,
  DEFAULT_THEME_IMAGE,
} from "@mentis/contracts/admin";
import { ThemeImageSlotEnum } from "@mentis/contracts/enums";
import { getFromApi, sendToApi } from "@/lib/api/client";

export type ThemeImageFiles = Partial<Record<ThemeImageSlotEnum, File>>;

type SlotUpload = AdminThemeImageUploadResponse & {
  slot: ThemeImageSlotEnum;
  previousImage: string | null;
};

const EXPECTED_IMAGE_FIELD = {
  [ThemeImageSlotEnum.IMAGE]: "expectedImage",
  [ThemeImageSlotEnum.WIDE_IMAGE]: "expectedWideImage",
} as const satisfies Record<ThemeImageSlotEnum, keyof AdminThemeWrite>;

const UPLOAD_TOKEN_FIELD = {
  [ThemeImageSlotEnum.IMAGE]: "imageUploadToken",
  [ThemeImageSlotEnum.WIDE_IMAGE]: "wideImageUploadToken",
} as const satisfies Record<ThemeImageSlotEnum, keyof AdminThemeWrite>;

const expectedImageOf = (theme: AdminThemeWrite, slot: ThemeImageSlotEnum): string | null => {
  const expected = theme[EXPECTED_IMAGE_FIELD[slot]];
  return expected === undefined ? theme[slot] : expected;
};

export async function uploadThemeImage(file: File, input: AdminThemeImageUpload) {
  const upload = await sendToApi(
    "POST",
    "/themes/image-upload-url",
    input,
    adminThemeImageUploadResponseSchema,
  );
  let stored: Response;
  try {
    stored = await fetch(upload.signedUrl, {
      method: "PUT",
      headers: { "content-type": "image/webp" },
      body: file,
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new Error(
      "Connexion interrompue pendant l’import. L’image actuelle est conservée. Réessayez.",
    );
  }
  if (!stored.ok) throw new Error("L’import a échoué. L’image actuelle est conservée. Réessayez.");
  return upload;
}

export async function cleanupThemeImage(token: string): Promise<void> {
  await sendToApi("POST", "/themes/image-cleanup", { token }, adminThemeImageCleanupResponseSchema);
}

export async function saveThemeWithImages(input: {
  id?: string;
  theme: AdminThemeWrite;
  files: ThemeImageFiles;
}): Promise<AdminThemeResponse> {
  const { id, theme, files } = input;
  const uploads: SlotUpload[] = [];
  const payload: AdminThemeWrite = { ...theme };
  for (const slot of Object.values(ThemeImageSlotEnum)) {
    const file = files[slot];
    if (!file) continue;
    const previousImage = expectedImageOf(theme, slot);
    const upload = await uploadThemeImage(file, {
      slot,
      themeId: id,
      newThemeId: id === undefined ? uploads[0]?.path.split("/")[0] : undefined,
      name: theme.name,
      expectedImage: previousImage,
    });
    uploads.push({ ...upload, slot, previousImage });
    payload[slot] = upload.path;
    payload[UPLOAD_TOKEN_FIELD[slot]] = upload.token;
  }
  try {
    return await sendToApi(
      id ? "PATCH" : "POST",
      id ? `/themes/${id}` : "/themes",
      payload,
      adminThemeResponseSchema,
    );
  } catch (failure) {
    const recovered = uploads.length ? await recoverLostWrite(uploads) : undefined;
    if (recovered) return recovered;
    throw new Error(
      failure instanceof Error ? failure.message : "Enregistrement impossible. Réessayez.",
    );
  }
}

// A write whose response was lost may still have committed: the stored Theme tells, then cleans up.
async function recoverLostWrite(uploads: SlotUpload[]): Promise<AdminThemeResponse | undefined> {
  const themes = await getFromApi("/themes", adminThemeListResponseSchema).catch(() => []);
  const stored = themes.find((row) => uploads.some((upload) => row[upload.slot] === upload.path));
  if (!stored) return undefined;
  const cleanupTokens: string[] = [];
  for (const upload of uploads) {
    if (upload.previousImage === null || upload.previousImage === DEFAULT_THEME_IMAGE) continue;
    try {
      await cleanupThemeImage(upload.token);
    } catch {
      cleanupTokens.push(upload.token);
    }
  }
  return cleanupTokens.length ? { ...stored, cleanupTokens } : stored;
}
