"use client";

import { DEFAULT_THEME_IMAGE } from "@mentis/contracts/admin";
import { ThemeImageSlotEnum } from "@mentis/contracts/enums";
import Image from "next/image";

import { DeletionDialog } from "./deletion-dialog";

const RESET_COPY = {
  [ThemeImageSlotEnum.IMAGE]: {
    title: "Supprimer l’image du thème ?",
    consequence:
      "L’image actuelle sera supprimée de Supabase Storage. default.webp deviendra immédiatement l’image associée au thème.",
    confirmLabel: "Supprimer et réinitialiser",
  },
  [ThemeImageSlotEnum.WIDE_IMAGE]: {
    title: "Supprimer l’image secondaire du thème ?",
    consequence:
      "L’image secondaire actuelle sera supprimée de Supabase Storage. Le thème n’aura plus d’image secondaire.",
    confirmLabel: "Supprimer",
  },
};

export function ThemeImageResetDialog({
  slot,
  publicBaseUrl,
  isBusy,
  onDismiss,
  onConfirm,
}: {
  slot: ThemeImageSlotEnum;
  publicBaseUrl: string;
  isBusy: boolean;
  onDismiss: () => void;
  onConfirm: () => void;
}) {
  const { title, consequence, confirmLabel } = RESET_COPY[slot];
  return (
    <DeletionDialog
      title={title}
      confirmLabel={confirmLabel}
      isBusy={isBusy}
      onDismiss={onDismiss}
      onConfirm={onConfirm}
    >
      <p className="text-sm text-zinc-600">{consequence}</p>
      {slot === ThemeImageSlotEnum.IMAGE ? (
        <div className="relative h-44 w-full">
          <Image
            src={`${publicBaseUrl}${DEFAULT_THEME_IMAGE}`}
            alt="Image par défaut : default.webp"
            fill
            sizes="(max-width: 640px) 100vw, 400px"
            unoptimized
            className="rounded-lg object-contain"
          />
        </div>
      ) : null}
    </DeletionDialog>
  );
}
