import Image from "next/image";

import type { ThemeObject } from "../types";

const themeCountLabel = (count: number): string => {
  if (count === 0) return "Aucun thème";
  return count === 1 ? "1 thème" : `${count} thèmes`;
};

interface ThemeObjectCardProps {
  themeObject: ThemeObject;
  // Absent while the Themes are unknown, so a failed load never reads as « Aucun thème ».
  themeCount: number | undefined;
}

export const ThemeObjectCard = ({ themeObject, themeCount }: ThemeObjectCardProps) => {
  return (
    <li className="flex min-w-0 flex-col gap-2">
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
      </div>
      <div>
        <p className="wrap-anywhere text-sm text-zinc-900">{themeObject.name}</p>
        {themeCount === undefined ? null : (
          <p className="text-xs text-zinc-500">{themeCountLabel(themeCount)}</p>
        )}
      </div>
    </li>
  );
};
