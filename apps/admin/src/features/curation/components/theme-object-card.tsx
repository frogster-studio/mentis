import Image from "next/image";

import type { Theme, ThemeObject } from "../types";

const themeCountLabel = (count: number): string => {
  if (count === 0) return "Aucun thème";
  return count === 1 ? "1 thème" : `${count} thèmes`;
};

interface ThemeObjectCardProps {
  themeObject: ThemeObject;
  // Absent while the Themes are unknown, so a failed load never reads as « Aucun thème ».
  themes: Theme[] | undefined;
  onDelete: (themes: Theme[]) => void;
}

export const ThemeObjectCard = ({ themeObject, themes, onDelete }: ThemeObjectCardProps) => {
  const deleteLabel = `Supprimer « ${themeObject.name} »`;

  return (
    <li className="group flex min-w-0 flex-col gap-2">
      <div className="relative aspect-square rounded-lg bg-zinc-50">
        <Image
          src={themeObject.imageUrl}
          alt=""
          fill
          draggable={false}
          loading="lazy"
          unoptimized
          className="rounded-lg object-contain p-3"
        />
        {themes ? (
          <button
            type="button"
            onClick={() => onDelete(themes)}
            title={deleteLabel}
            aria-label={deleteLabel}
            className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-lg bg-white text-zinc-500 opacity-0 outline-none transition hover:bg-zinc-100 hover:text-red-600 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-sky-400 group-hover:opacity-100"
          >
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="size-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2.5 4.5h11M6 4.5v-2h4v2M4 4.5l.5 9h7l.5-9M6.75 7v4M9.25 7v4" />
            </svg>
          </button>
        ) : null}
      </div>
      <div>
        <p className="wrap-anywhere text-sm text-zinc-900">{themeObject.name}</p>
        {themes ? <p className="text-xs text-zinc-500">{themeCountLabel(themes.length)}</p> : null}
      </div>
    </li>
  );
};
