import { z } from "zod";

export const THEME_OBJECT_NAME_MAX_LENGTH = 200;

export const adminThemeObjectIdSchema = z.guid();

// Never trimmed: the name is the file name exactly as the Editor typed it.
export const adminThemeObjectImportQuerySchema = z.object({
  name: z.string().min(1).max(THEME_OBJECT_NAME_MAX_LENGTH),
});
export type AdminThemeObjectImportQuery = z.infer<typeof adminThemeObjectImportQuerySchema>;

export const adminThemeObjectResponseSchema = z.object({
  id: z.guid(),
  // Unbounded here: the suffix of a taken name may push it past the import limit.
  name: z.string(),
  imageUrl: z.url(),
});
export type AdminThemeObjectResponse = z.infer<typeof adminThemeObjectResponseSchema>;

export const adminThemeObjectListResponseSchema = z.array(adminThemeObjectResponseSchema);
export type AdminThemeObjectListResponse = z.infer<typeof adminThemeObjectListResponseSchema>;
