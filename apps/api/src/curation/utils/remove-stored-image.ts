import { BadGatewayException } from "@nestjs/common";
import type { SupabaseClient } from "@supabase/supabase-js";

// A row outlives a failed removal, so a retry can finish the deletion instead of orphaning the file.
export const removeStoredImage = async (
  supabase: SupabaseClient,
  bucket: string,
  path: string,
): Promise<void> => {
  const removed = await supabase.storage
    .from(bucket)
    .remove([path])
    .then(
      ({ error }) => error === null,
      () => false,
    );
  if (!removed) throw new BadGatewayException("Impossible de supprimer l’image. Réessayez.");
};
