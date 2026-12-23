import { BadRequestException } from "@nestjs/common";
import type { StaticWebp } from "../types/static-webp";
import { readWebpHeader } from "./read-webp-header";

// The API stores a file as sent, so anything but a finished static WebP is refused.
export const readStaticWebp = (file: unknown): StaticWebp => {
  const header = Buffer.isBuffer(file) ? readWebpHeader(file) : null;
  if (!Buffer.isBuffer(file) || header === null) {
    throw new BadRequestException("L’image doit être un fichier WebP.");
  }
  if (header.animated) throw new BadRequestException("L’image ne doit pas être animée.");
  return { bytes: file, width: header.width, height: header.height };
};
