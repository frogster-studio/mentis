const BYTES_PER_KILOBYTE = 1024;
const WEBP_HEADER_BYTES = 30;
const CHUNK_DATA_OFFSET = 20;
const VP8L_SIGNATURE = 0x2f;
const VP8X_ANIMATION_FLAG = 0x02;
const FOURTEEN_BITS = 0x3fff;

const FORMAT_ERROR = "L’image doit être un fichier WebP.";
const ANIMATED_ERROR = "L’image ne doit pas être animée.";
const UNREADABLE_ERROR = "Impossible de lire cette image. Choisissez un autre fichier.";
const SEVERAL_IMAGES_ERROR = "Choisissez une seule image à la fois.";

export interface ImageRule {
  width: number;
  height: number;
  maxKilobytes: number;
}

export const THEME_IMAGE_RULE: ImageRule = { width: 750, height: 1024, maxKilobytes: 200 };
export const WIDE_IMAGE_RULE: ImageRule = { width: 1600, height: 900, maxKilobytes: 400 };

interface WebpHeader {
  width: number;
  height: number;
  animated: boolean;
}

type StaticWebpCheck = { webp: WebpHeader } | { error: string };

interface ImageCandidate {
  name: string;
  type: string;
  size: number;
  header: Uint8Array;
}

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end));

const uint24 = (view: DataView, offset: number) =>
  view.getUint8(offset) | (view.getUint8(offset + 1) << 8) | (view.getUint8(offset + 2) << 16);

const hasWebpSignature = (bytes: Uint8Array) =>
  bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP";

const readWebpHeader = (bytes: Uint8Array): WebpHeader | null => {
  if (bytes.length < CHUNK_DATA_OFFSET) return null;
  const chunk = new DataView(bytes.buffer, bytes.byteOffset + CHUNK_DATA_OFFSET);
  switch (ascii(bytes, 12, 16)) {
    case "VP8 ": {
      const hasStartCode =
        chunk.byteLength >= 10 &&
        chunk.getUint8(3) === 0x9d &&
        chunk.getUint8(4) === 0x01 &&
        chunk.getUint8(5) === 0x2a;
      if (!hasStartCode) return null;
      return {
        width: chunk.getUint16(6, true) & FOURTEEN_BITS,
        height: chunk.getUint16(8, true) & FOURTEEN_BITS,
        animated: false,
      };
    }
    case "VP8L": {
      if (chunk.byteLength < 5 || chunk.getUint8(0) !== VP8L_SIGNATURE) return null;
      const bits = chunk.getUint32(1, true);
      return {
        width: (bits & FOURTEEN_BITS) + 1,
        height: ((bits >>> 14) & FOURTEEN_BITS) + 1,
        animated: false,
      };
    }
    case "VP8X":
      if (chunk.byteLength < 10) return null;
      return {
        width: uint24(chunk, 4) + 1,
        height: uint24(chunk, 7) + 1,
        animated: (chunk.getUint8(0) & VP8X_ANIMATION_FLAG) !== 0,
      };
    default:
      return null;
  }
};

const checkStaticWebp = ({ name, type, header }: ImageCandidate): StaticWebpCheck => {
  const isDeclaredWebp = name.toLowerCase().endsWith(".webp") && ["", "image/webp"].includes(type);
  if (!isDeclaredWebp || !hasWebpSignature(header)) return { error: FORMAT_ERROR };
  const webp = readWebpHeader(header);
  if (webp === null) return { error: UNREADABLE_ERROR };
  return webp.animated ? { error: ANIMATED_ERROR } : { webp };
};

const readCandidate = async (file: File): Promise<ImageCandidate | null> => {
  try {
    const header = new Uint8Array(await file.slice(0, WEBP_HEADER_BYTES).arrayBuffer());
    return { name: file.name, type: file.type, size: file.size, header };
  } catch {
    return null;
  }
};

export async function staticWebpFileError(file: File): Promise<string | null> {
  const candidate = await readCandidate(file);
  if (candidate === null) return UNREADABLE_ERROR;
  const check = checkStaticWebp(candidate);
  return "error" in check ? check.error : null;
}

export function imageRuleError(candidate: ImageCandidate, rule: ImageRule): string | null {
  const check = checkStaticWebp(candidate);
  if ("error" in check) return check.error;
  const { webp } = check;
  if (webp.width !== rule.width || webp.height !== rule.height) {
    return `L’image doit mesurer ${rule.width} × ${rule.height} px.`;
  }
  if (candidate.size > rule.maxKilobytes * BYTES_PER_KILOBYTE) {
    return `L’image dépasse ${rule.maxKilobytes} Ko.`;
  }
  return null;
}

export async function selectedImageError(
  files: readonly File[],
  rule: ImageRule,
): Promise<string | null> {
  if (files.length !== 1) return SEVERAL_IMAGES_ERROR;
  const candidate = await readCandidate(files[0]);
  return candidate === null ? UNREADABLE_ERROR : imageRuleError(candidate, rule);
}
