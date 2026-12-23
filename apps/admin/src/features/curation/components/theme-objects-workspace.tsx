"use client";

import { type ChangeEvent, useMemo, useRef, useState } from "react";

import { AppHeader } from "@/components/app-header";
import { useLeaveWarning } from "@/components/workspace-shell";
import { useThemeObjects, useThemes } from "../api";
import { searchThemeObjects } from "../search-theme-objects";
import { sortThemeObjects } from "../sort-theme-objects";
import type { Theme, ThemeObject } from "../types";
import { Column } from "./column";
import { ErrorBanner } from "./error-banner";
import { ThemeObjectCard } from "./theme-object-card";
import { ThemeObjectDeleteDialog } from "./theme-object-delete-dialog";
import { ThemeObjectImportReport } from "./theme-object-import-report";
import { useFileDrop } from "./use-file-drop";
import { useThemeObjectImport } from "./use-theme-object-import";
import { useWorkspaceQuery } from "./use-workspace-query";
import { WorkspaceSearch } from "./workspace-search";

export const ThemeObjectsWorkspace = () => {
  const { query, search } = useWorkspaceQuery();
  const themeObjects = useThemeObjects();
  const themes = useThemes();
  const { report, isImporting, importFiles, dismissReport } = useThemeObjectImport();
  const isDraggingFiles = useFileDrop(importFiles);
  const filePicker = useRef<HTMLInputElement>(null);
  // The Themes are kept as confirmed, or the refetch would empty the list before the dialog closes.
  const [deletion, setDeletion] = useState<{ themeObject: ThemeObject; themes: Theme[] } | null>(
    null,
  );
  useLeaveWarning(
    isImporting
      ? "L’import est en cours : les fichiers restants seront abandonnés. Quitter ?"
      : null,
  );

  const sorted = useMemo(() => sortThemeObjects(themeObjects.data ?? []), [themeObjects.data]);
  const found = useMemo(() => searchThemeObjects(query, sorted), [query, sorted]);

  const themesHolding = (themeObjectId: string) =>
    themes.data?.filter(({ objectIds }) => objectIds.includes(themeObjectId));

  const total = sorted.length;
  const count = found.length === total ? total : `${found.length} / ${total}`;
  const error = themeObjects.error ?? themes.error;

  const importPickedFiles = ({ target }: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(target.files ?? []);
    target.value = "";
    importFiles(files);
  };

  const emptyLabel = () => {
    if (themeObjects.data === undefined) return "Les objets n’ont pas pu être chargés.";
    return total === 0
      ? "Aucun objet pour l’instant."
      : "Aucun objet ne correspond à la recherche.";
  };

  return (
    <>
      <AppHeader
        center={<WorkspaceSearch label="Rechercher un objet" query={query} onSearch={search} />}
      />
      <main className="flex min-h-0 w-full flex-1 flex-col">
        {error ? <ErrorBanner message={error.message} /> : null}
        {report ? (
          <ThemeObjectImportReport
            report={report}
            isImporting={isImporting}
            onDismiss={dismissReport}
          />
        ) : null}
        <input
          ref={filePicker}
          type="file"
          accept=".webp,image/webp"
          multiple
          hidden
          onChange={importPickedFiles}
        />
        <div className="grid min-h-0 flex-1">
          <Column
            title={themeObjects.data === undefined ? "Objets" : `Objets · ${count}`}
            isLoading={themeObjects.isPending || themes.isPending}
            loadingLabel="Chargement…"
            isEmpty={found.length === 0}
            emptyLabel={emptyLabel()}
            create={{ label: "Importer des objets", onSelect: () => filePicker.current?.click() }}
          >
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-6 p-6">
              {found.map((themeObject) => (
                <ThemeObjectCard
                  key={themeObject.id}
                  themeObject={themeObject}
                  themes={themesHolding(themeObject.id)}
                  onDelete={(themes) => setDeletion({ themeObject, themes })}
                />
              ))}
            </ul>
          </Column>
        </div>
      </main>
      {deletion ? (
        <ThemeObjectDeleteDialog {...deletion} onClose={() => setDeletion(null)} />
      ) : null}
      {isDraggingFiles ? (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center border-2 border-sky-500 bg-sky-50/90 text-sky-700 text-sm">
          Déposez vos images ici
        </div>
      ) : null}
    </>
  );
};
