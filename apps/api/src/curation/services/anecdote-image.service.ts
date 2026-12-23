import { randomUUID } from "node:crypto";
import { type AdminAnecdoteResponse, adminAnecdoteResponseSchema } from "@mentis/contracts/admin";
import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE } from "../../_config/supabase.config";
import { ANECDOTE_IMAGES_BUCKET } from "../../catalog/utils/anecdote-image-url";
import { CurationRepository } from "../repositories/curation.repository";
import { readStaticWebp } from "../utils/read-static-webp";

const ANECDOTE_IMAGE_WIDTH = 750;
const ANECDOTE_IMAGE_HEIGHT = 1024;

@Injectable()
export class AnecdoteImageService {
  constructor(
    @Inject(SUPABASE) private readonly supabase: SupabaseClient,
    private readonly repository: CurationRepository,
  ) {}

  async replaceAnecdoteImage(id: string, file: unknown): Promise<AdminAnecdoteResponse> {
    const bytes = this.readFinishedImage(file);
    const stored = await this.repository.findAnecdote(id);
    if (stored === null) throw new NotFoundException("Anecdote introuvable.");
    const bucket = this.supabase.storage.from(ANECDOTE_IMAGES_BUCKET);
    // A fresh path per upload, so the CDN never serves the replaced image.
    const path = `${id}/${randomUUID()}.webp`;
    const { error } = await bucket.upload(path, bytes, { contentType: "image/webp" });
    if (error) throw new BadGatewayException("Impossible d’enregistrer l’image. Réessayez.");
    const updated = await this.repository.updateAnecdote({ id, image: path });
    if (updated === null) throw new NotFoundException("Anecdote introuvable.");
    if (stored.image !== null) {
      // The reference has already moved, so a failed deletion only orphans the previous object.
      await bucket.remove([stored.image]).catch(() => undefined);
    }
    return adminAnecdoteResponseSchema.parse(updated);
  }

  // The object goes first, so a row deletion that fails is finished by a retry, never orphaning it.
  async deleteAnecdote(id: string): Promise<void> {
    const stored = await this.repository.findAnecdote(id);
    if (stored === null) throw new NotFoundException("Anecdote introuvable.");
    if (stored.image !== null) {
      const removed = await this.supabase.storage
        .from(ANECDOTE_IMAGES_BUCKET)
        .remove([stored.image])
        .then(
          ({ error }) => error === null,
          () => false,
        );
      if (!removed) throw new BadGatewayException("Impossible de supprimer l’image. Réessayez.");
    }
    if (!(await this.repository.deleteAnecdote(id))) {
      throw new NotFoundException("Anecdote introuvable.");
    }
  }

  private readFinishedImage(file: unknown): Buffer {
    const { bytes, width, height } = readStaticWebp(file);
    if (width !== ANECDOTE_IMAGE_WIDTH || height !== ANECDOTE_IMAGE_HEIGHT) {
      throw new BadRequestException(
        `L’image doit mesurer ${ANECDOTE_IMAGE_WIDTH} × ${ANECDOTE_IMAGE_HEIGHT} px.`,
      );
    }
    return bytes;
  }
}
