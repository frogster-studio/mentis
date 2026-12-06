"use client";

import { DEFAULT_THEME_IMAGE } from "@mentis/contracts/admin";
import { ThemeImageSlotEnum } from "@mentis/contracts/enums";
import { THEME_IMAGE_RULE, WIDE_IMAGE_RULE } from "../image-rule";
import { ImageDropZone } from "./image-drop-zone";

const SLOT_FIELD = {
  [ThemeImageSlotEnum.IMAGE]: { rule: THEME_IMAGE_RULE, imageAlt: "Image actuelle du thème" },
  [ThemeImageSlotEnum.WIDE_IMAGE]: {
    rule: WIDE_IMAGE_RULE,
    imageAlt: "Image secondaire actuelle du thème",
  },
};

interface ImageFieldProps {
  slot: ThemeImageSlotEnum;
  path: string | null;
  publicBaseUrl?: string;
  file: File | null;
  isBusy: boolean;
  onFileChange: (file: File | null) => void;
  onReset?: () => void;
}

export const ImageField = ({
  slot,
  path,
  publicBaseUrl,
  file,
  isBusy,
  onFileChange,
  onReset,
}: ImageFieldProps) => {
  const isDefault = path === DEFAULT_THEME_IMAGE;
  const isResettable = path !== null && !isDefault;

  return (
    <ImageDropZone
      rule={SLOT_FIELD[slot].rule}
      imageUrl={path && publicBaseUrl ? `${publicBaseUrl}${path}` : null}
      imageAlt={SLOT_FIELD[slot].imageAlt}
      emptyFrameLabel={path === null ? "Aucune image secondaire" : "Chargement de l’image…"}
      file={file}
      isBusy={isBusy}
      onFileChange={onFileChange}
      caption={
        path ? (
          <p className="break-all text-xs text-orange-500 text-center pb-2">
            {path.split("/").at(-1)} {isDefault ? "(image par défaut)" : null}
          </p>
        ) : null
      }
    >
      {isResettable && onReset ? (
        <button
          type="button"
          disabled={isBusy || file !== null}
          className="self-start text-sm text-zinc-600 hover:text-sky-700 disabled:opacity-40"
          onClick={onReset}
        >
          Supprimer l’image
        </button>
      ) : null}
      {file && isResettable ? (
        <p className="text-xs text-zinc-500">
          Annulez la sélection avant de supprimer l’image actuelle.
        </p>
      ) : null}
    </ImageDropZone>
  );
};
