"use client";

import { DEFAULT_THEME_IMAGE } from "@mentis/contracts/admin";
import { ThemeImageSlotEnum } from "@mentis/contracts/enums";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { TonalButton } from "./tonal-button";

const RESET_COPY = {
  [ThemeImageSlotEnum.IMAGE]: {
    title: "Supprimer l’image du thème",
    consequence:
      "L’image actuelle sera supprimée de Supabase Storage. default.webp deviendra immédiatement l’image associée au thème.",
    confirmLabel: "Supprimer et réinitialiser",
  },
  [ThemeImageSlotEnum.WIDE_IMAGE]: {
    title: "Supprimer l’image secondaire du thème",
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
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const focused = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (focused instanceof HTMLElement) focused.focus();
    };
  }, []);
  const copy = RESET_COPY[slot];
  return (
    <dialog
      ref={dialog}
      aria-label={copy.title}
      aria-busy={isBusy}
      onCancel={(event) => {
        event.preventDefault();
        if (!isBusy) onDismiss();
      }}
      className="m-auto w-full max-w-md rounded-lg bg-white p-6 shadow-xl backdrop:bg-zinc-900/40"
    >
      <div className="flex flex-col gap-5">
        <h2 className="text-lg text-zinc-900">{copy.title} ?</h2>
        <p className="text-sm text-zinc-600">{copy.consequence}</p>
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
        <div className="flex justify-end gap-4">
          <button
            type="button"
            disabled={isBusy}
            onClick={onDismiss}
            className="text-sm text-zinc-500 disabled:opacity-50"
          >
            Annuler
          </button>
          <TonalButton type="button" isDisabled={isBusy} onClick={onConfirm}>
            {isBusy ? "Suppression…" : copy.confirmLabel}
          </TonalButton>
        </div>
      </div>
    </dialog>
  );
}
