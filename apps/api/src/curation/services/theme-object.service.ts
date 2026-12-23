import { randomUUID } from "node:crypto";
import {
  type AdminThemeObjectResponse,
  adminThemeObjectResponseSchema,
} from "@mentis/contracts/admin";
import { BadGatewayException, Inject, Injectable } from "@nestjs/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ENV, type Env } from "../../_config/env.config";
import { SUPABASE } from "../../_config/supabase.config";
import { CurationRepository } from "../repositories/curation.repository";
import { freeThemeObjectName } from "../utils/free-theme-object-name";
import { readStaticWebp } from "../utils/read-static-webp";
import { THEME_OBJECTS_BUCKET, themeObjectImageUrl } from "../utils/theme-object-image-url";

@Injectable()
export class ThemeObjectService {
  constructor(
    @Inject(SUPABASE) private readonly supabase: SupabaseClient,
    @Inject(ENV) private readonly env: Env,
    private readonly repository: CurationRepository,
  ) {}

  async importThemeObject(name: string, file: unknown): Promise<AdminThemeObjectResponse> {
    const { bytes } = readStaticWebp(file);
    const path = `${randomUUID()}.webp`;
    const { error } = await this.supabase.storage
      .from(THEME_OBJECTS_BUCKET)
      .upload(path, bytes, { contentType: "image/webp" });
    if (error) throw new BadGatewayException("Impossible d’enregistrer l’image. Réessayez.");
    // Read after the slow upload, so another tab's import has little time to take the same name.
    const stored = await this.repository.listThemeObjects();
    const takenNames = stored.map((themeObject) => themeObject.name);
    const created = await this.repository.createThemeObject({
      name: freeThemeObjectName(name, takenNames),
      image: path,
    });
    return adminThemeObjectResponseSchema.parse({
      id: created.id,
      name: created.name,
      imageUrl: themeObjectImageUrl(this.env.SUPABASE_URL, created.image),
    });
  }
}
