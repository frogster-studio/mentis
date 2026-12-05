import {
  type AdminThemeImageUpload,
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

export async function saveThemeWithImage(input: {
  id?: string;
  theme: AdminThemeWrite;
  file?: File;
}): Promise<AdminThemeResponse> {
  const { id, theme, file } = input;
  const upload = file
    ? await uploadThemeImage(file, {
        slot: ThemeImageSlotEnum.IMAGE,
        themeId: id,
        name: theme.name,
        expectedImage: theme.expectedImage ?? theme.image,
      })
    : undefined;
  const payload = upload ? { ...theme, image: upload.path, imageUploadToken: upload.token } : theme;
  try {
    return await sendToApi(
      id ? "PATCH" : "POST",
      id ? `/themes/${id}` : "/themes",
      payload,
      adminThemeResponseSchema,
    );
  } catch (failure) {
    if (upload) {
      const themes = await getFromApi("/themes", adminThemeListResponseSchema).catch(() => []);
      const stored = themes.find((row) => row.image === upload.path);
      if (stored) {
        if ((theme.expectedImage ?? theme.image) === DEFAULT_THEME_IMAGE) return stored;
        try {
          await cleanupThemeImage(upload.token);
          return stored;
        } catch {
          return { ...stored, cleanupTokens: [upload.token] };
        }
      }
    }
    throw new Error(
      failure instanceof Error ? failure.message : "Enregistrement impossible. Réessayez.",
    );
  }
}
