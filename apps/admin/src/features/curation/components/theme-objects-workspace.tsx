"use client";

import { useMemo } from "react";

import { AppHeader } from "@/components/app-header";
import { useThemeObjects, useThemes } from "../api";
import { searchThemeObjects } from "../search-theme-objects";
import { sortThemeObjects } from "../sort-theme-objects";
import { Column } from "./column";
import { ErrorBanner } from "./error-banner";
import { ThemeObjectCard } from "./theme-object-card";
import { useWorkspaceQuery } from "./use-workspace-query";
import { WorkspaceSearch } from "./workspace-search";

export const ThemeObjectsWorkspace = () => {
  const { query, search } = useWorkspaceQuery();
  const themeObjects = useThemeObjects();
  const themes = useThemes();

  const sorted = useMemo(() => sortThemeObjects(themeObjects.data ?? []), [themeObjects.data]);
  const found = useMemo(() => searchThemeObjects(query, sorted), [query, sorted]);

  const themeCountOf = (themeObjectId: string) =>
    themes.data?.filter(({ objectIds }) => objectIds.includes(themeObjectId)).length;

  const total = sorted.length;
  const count = found.length === total ? total : `${found.length} / ${total}`;
  const error = themeObjects.error ?? themes.error;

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
        <div className="grid min-h-0 flex-1">
          <Column
            title={themeObjects.data === undefined ? "Objets" : `Objets · ${count}`}
            isLoading={themeObjects.isPending || themes.isPending}
            loadingLabel="Chargement…"
            isEmpty={found.length === 0}
            emptyLabel={emptyLabel()}
          >
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-6 p-6">
              {found.map((themeObject) => (
                <ThemeObjectCard
                  key={themeObject.id}
                  themeObject={themeObject}
                  themeCount={themeCountOf(themeObject.id)}
                />
              ))}
            </ul>
          </Column>
        </div>
      </main>
    </>
  );
};
