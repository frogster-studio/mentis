import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import {
  type AdminThemeImageConfig,
  type AdminThemeImageUpload,
  type AdminThemeImageUploadResponse,
  type AdminThemeWrite,
  adminThemeImageConfigSchema,
  adminThemeImageUploadResponseSchema,
  DEFAULT_THEME_IMAGE,
} from "@mentis/contracts/admin";
import { ThemeImageSlotEnum } from "@mentis/contracts/enums";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ENV, type Env } from "../../_config/env.config";
import { SUPABASE } from "../../_config/supabase.config";
import { ThemeEntity } from "../../_database/entities/theme.entity";
import { THEME_IMAGES_BUCKET } from "../../catalog/utils/theme-image-url";
import { CurationRepository } from "../repositories/curation.repository";
import { slugify } from "../utils/slugify";

type ImageAuthorization = {
  slot: ThemeImageSlotEnum;
  id: string;
  slug: string;
  path: string | null;
  previousImage: string | null;
  previousUpdatedAt?: string;
  expiresAt: number;
};

const UPLOAD_TOKEN_FIELD = {
  [ThemeImageSlotEnum.IMAGE]: "imageUploadToken",
  [ThemeImageSlotEnum.WIDE_IMAGE]: "wideImageUploadToken",
} as const satisfies Record<ThemeImageSlotEnum, keyof AdminThemeWrite>;

const FILE_SUFFIX = {
  [ThemeImageSlotEnum.IMAGE]: "",
  [ThemeImageSlotEnum.WIDE_IMAGE]: "-wide",
} as const satisfies Record<ThemeImageSlotEnum, string>;

// Before any upload a Theme holds the shared default image and no Wide Image.
export const initialImageOf = (slot: ThemeImageSlotEnum): string | null =>
  slot === ThemeImageSlotEnum.IMAGE ? DEFAULT_THEME_IMAGE : null;

@Injectable()
export class ThemeImageService {
  constructor(
    @Inject(SUPABASE) private readonly supabase: SupabaseClient,
    @Inject(ENV) private readonly env: Env,
    private readonly repository: CurationRepository,
  ) {}

  config(): AdminThemeImageConfig {
    return adminThemeImageConfigSchema.parse({
      publicBaseUrl: `${this.env.SUPABASE_URL}/storage/v1/object/public/${THEME_IMAGES_BUCKET}/`,
    });
  }

  async createUploadUrl(input: AdminThemeImageUpload): Promise<AdminThemeImageUploadResponse> {
    const stored = input.themeId ? await this.repository.findTheme(input.themeId) : null;
    if (input.themeId && !stored) throw new NotFoundException("Thème introuvable.");
    if (input.newThemeId && (await this.repository.findTheme(input.newThemeId)))
      throw new ConflictException("Ce thème existe déjà. Rechargez la page.");
    const previousImage = stored ? stored[input.slot] : initialImageOf(input.slot);
    if (previousImage !== input.expectedImage)
      throw new ConflictException("L’image a changé. Rechargez le thème.");
    const id = stored?.id ?? input.newThemeId ?? randomUUID();
    const slug = stored?.slug ?? slugify(input.name);
    if (!slug) throw new BadRequestException("Le nom doit contenir une lettre ou un chiffre.");
    const path = `${id}/${randomUUID()}/${slug}${FILE_SUFFIX[input.slot]}.webp`;
    if (path.length > 255)
      throw new BadRequestException("Le nom du thème est trop long pour son image.");
    const { data, error } = await this.supabase.storage
      .from(THEME_IMAGES_BUCKET)
      .createSignedUploadUrl(path);
    if (error)
      throw new BadRequestException("Impossible de préparer l’import de l’image. Réessayez.");
    return adminThemeImageUploadResponseSchema.parse({
      path,
      signedUrl: data.signedUrl,
      token: this.sign({
        slot: input.slot,
        id,
        slug,
        path,
        previousImage,
        previousUpdatedAt: stored?.updatedAt?.toISOString(),
        expiresAt: Date.now() + 2 * 60 * 60 * 1000,
      }),
    });
  }

  // Both uploads of a new Theme must name the id it will be born with.
  async authorize(theme: AdminThemeWrite, stored?: ThemeEntity): Promise<string | undefined> {
    const ids = new Set<string>();
    for (const slot of Object.values(ThemeImageSlotEnum)) {
      const id = await this.authorizeSlot(slot, theme, stored);
      if (id) ids.add(id);
    }
    if (ids.size > 1)
      throw new ConflictException(
        "Ces imports ne visent pas le même thème. Sélectionnez à nouveau les images.",
      );
    return [...ids][0];
  }

  private async authorizeSlot(
    slot: ThemeImageSlotEnum,
    theme: AdminThemeWrite,
    stored?: ThemeEntity,
  ): Promise<string | undefined> {
    const image = theme[slot];
    if (image === null || image === initialImageOf(slot) || image === stored?.[slot])
      return undefined;
    const authorization = this.read(theme[UPLOAD_TOKEN_FIELD[slot]] ?? "");
    if (
      authorization.slot !== slot ||
      authorization.path !== image ||
      authorization.expiresAt < Date.now() ||
      (stored
        ? authorization.id !== stored.id ||
          authorization.slug !== stored.slug ||
          authorization.previousImage !== stored[slot] ||
          authorization.previousUpdatedAt !== stored.updatedAt?.toISOString()
        : authorization.slug !== slugify(theme.name) ||
          authorization.previousImage !== initialImageOf(slot))
    )
      throw new ConflictException("Cet import n’est plus valide. Sélectionnez à nouveau l’image.");
    const { data, error } = await this.supabase.storage.from(THEME_IMAGES_BUCKET).info(image);
    if (error || !data) {
      throw new BadRequestException(
        "Impossible de vérifier l’image importée. Réessayez l’enregistrement.",
      );
    }
    if (data.contentType !== "image/webp")
      throw new BadRequestException("L’image importée doit être au format WebP.");
    if (typeof data.size !== "number" || !Number.isFinite(data.size) || data.size <= 0)
      throw new BadRequestException("L’image importée est vide ou sa taille est indisponible.");
    if (data.size > 2 * 1024 * 1024)
      throw new BadRequestException("L’image importée dépasse 2 Mo.");
    return authorization.id;
  }

  async cleanupReplacedImages(
    updated: ThemeEntity,
    stored: ThemeEntity,
  ): Promise<string[] | undefined> {
    const tokens: string[] = [];
    for (const slot of Object.values(ThemeImageSlotEnum)) {
      const token = await this.cleanupAfterSave(slot, updated, stored[slot]);
      if (token) tokens.push(token);
    }
    return tokens.length > 0 ? tokens : undefined;
  }

  async cleanupAfterSave(
    slot: ThemeImageSlotEnum,
    stored: ThemeEntity,
    previousImage: string | null,
  ): Promise<string | undefined> {
    if (previousImage === null || previousImage === stored[slot] || this.isDefault(previousImage))
      return undefined;
    const token = this.sign({
      slot,
      id: stored.id,
      slug: stored.slug,
      path: stored[slot],
      previousImage,
      expiresAt: 0,
    });
    try {
      await this.cleanup(token);
      return undefined;
    } catch {
      return token;
    }
  }

  async cleanup(token: string): Promise<void> {
    const { previousImage } = this.read(token);
    if (previousImage === null) throw new BadRequestException("Aucune ancienne image à supprimer.");
    if (this.isDefault(previousImage))
      throw new BadRequestException("L’image par défaut ne peut pas être supprimée.");
    if (await this.repository.isImageReferenced(previousImage)) {
      throw new ConflictException("Cette image est encore utilisée par un thème.");
    }
    const { error } = await this.supabase.storage.from(THEME_IMAGES_BUCKET).remove([previousImage]);
    if (error)
      throw new BadRequestException(
        "Image enregistrée, mais l’ancienne image n’a pas pu être supprimée. Réessayez le nettoyage.",
      );
  }

  private isDefault(path: string): boolean {
    return path === DEFAULT_THEME_IMAGE;
  }

  private sign(payload: ImageAuthorization): string {
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    return `${body}.${this.signature(body).toString("base64url")}`;
  }

  private signature(body: string): Buffer {
    return createHmac("sha256", this.env.SUPABASE_SECRET_KEY)
      .update(`theme-image:${body}`)
      .digest();
  }

  private read(token: string): ImageAuthorization {
    try {
      const [body, signature, extra] = token.split(".");
      const actual = Buffer.from(signature, "base64url");
      const expected = this.signature(body);
      if (extra || actual.length !== expected.length || !timingSafeEqual(actual, expected))
        throw new Error();
      return JSON.parse(Buffer.from(body, "base64url").toString()) as ImageAuthorization;
    } catch {
      throw new BadRequestException("Autorisation d’image invalide.");
    }
  }
}
