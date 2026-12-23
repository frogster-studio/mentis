import { THEME_OBJECT_NAME_MAX_LENGTH } from "@mentis/contracts/admin";
import { staticWebpFileError } from "./image-rule";

const BYTES_PER_MEGABYTE = 1024 * 1024;
const MAX_MEGABYTES = 4;

export function themeObjectNameOf(file: File): string {
  return file.name.replace(/\.webp$/i, "");
}

export async function themeObjectFileError(file: File): Promise<string | null> {
  const webpError = await staticWebpFileError(file);
  if (webpError !== null) return webpError;
  if (file.size > MAX_MEGABYTES * BYTES_PER_MEGABYTE) return `L’image dépasse ${MAX_MEGABYTES} Mo.`;
  if (themeObjectNameOf(file).length > THEME_OBJECT_NAME_MAX_LENGTH) {
    return `Le nom de l’image dépasse ${THEME_OBJECT_NAME_MAX_LENGTH} caractères.`;
  }
  return null;
}
