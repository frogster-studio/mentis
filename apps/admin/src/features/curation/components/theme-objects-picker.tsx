import { useState } from "react";

import { useThemeObjects } from "../api";
import { searchThemeObjects } from "../search-theme-objects";
import { CONTROL } from "./control";
import { ModalDialog } from "./modal-dialog";
import { ThemeObjectThumbnail } from "./theme-object-thumbnail";
import { TonalButton } from "./tonal-button";

interface ThemeObjectsPickerProps {
  objectIds: string[];
  onToggle: (objectId: string) => void;
  onClose: () => void;
}

export const ThemeObjectsPicker = ({ objectIds, onToggle, onClose }: ThemeObjectsPickerProps) => {
  const { data: themeObjects = [] } = useThemeObjects();
  const [query, setQuery] = useState("");
  const found = searchThemeObjects(query, themeObjects);

  return (
    <ModalDialog title="Choisir les objets" width="max-w-3xl" onDismiss={onClose}>
      <input
        type="text"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Rechercher un objet"
        aria-label="Rechercher un objet"
        className={CONTROL}
      />
      <div className="h-[50vh] overflow-y-auto">
        {found.length > 0 ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-3 p-1">
            {found.map(({ id, name, imageUrl }) => (
              <li key={id} className="min-w-0">
                <button
                  type="button"
                  aria-pressed={objectIds.includes(id)}
                  onClick={() => onToggle(id)}
                  className="flex w-full flex-col gap-2 rounded-lg p-2 text-left text-sm text-zinc-900 outline-none transition-colors hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-sky-400 aria-pressed:bg-sky-100 aria-pressed:text-sky-700"
                >
                  <ThemeObjectThumbnail imageUrl={imageUrl} />
                  <span className="wrap-anywhere">{name}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">
            {themeObjects.length === 0
              ? "Aucun objet pour l’instant."
              : "Aucun objet ne correspond à la recherche."}
          </p>
        )}
      </div>
      <div className="flex justify-end">
        <TonalButton type="button" onClick={onClose}>
          Fermer
        </TonalButton>
      </div>
    </ModalDialog>
  );
};
