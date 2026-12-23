export const THEME_OBJECTS_BUCKET = "theme-objects";

// The bucket is public-read, so the URL is composed here rather than requested.
export const themeObjectImageUrl = (supabaseUrl: string, path: string): string =>
  `${supabaseUrl}/storage/v1/object/public/${THEME_OBJECTS_BUCKET}/${path}`;
