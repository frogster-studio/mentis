"use client";

import type { AdminAnecdoteResponse } from "@mentis/contracts/admin";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import { AppHeader } from "@/components/app-header";
import { useReportUnsavedChanges } from "@/components/workspace-shell";
import { useAnecdotes } from "../api";
import { replaceUrlParam } from "../replace-url-param";
import { searchAnecdotes } from "../search-anecdotes";
import { AnecdoteForm } from "./anecdote-form";
import { AnecdoteText } from "./anecdote-text";
import { AnecdoteThumbnail } from "./anecdote-thumbnail";
import { Column } from "./column";
import { ErrorBanner } from "./error-banner";
import { Row } from "./row";
import { useWorkspaceQuery } from "./use-workspace-query";
import { WorkspaceSearch } from "./workspace-search";

const ANECDOTE_PARAM = "anecdote";

export const AnecdotesWorkspace = () => {
  const searchParams = useSearchParams();
  const { query, search } = useWorkspaceQuery();
  const [selectedId, setSelectedId] = useState(searchParams.get(ANECDOTE_PARAM));
  const [isCreating, setIsCreating] = useState(false);
  // One session per opened form: a create turning into its saved Anecdote keeps a failed image.
  const [formSession, setFormSession] = useState(0);
  const [isFormDirty, setIsFormDirty] = useState(false);
  useReportUnsavedChanges(isFormDirty);
  const anecdotes = useAnecdotes();

  const found = useMemo(
    () => searchAnecdotes(query, anecdotes.data ?? []),
    [query, anecdotes.data],
  );

  const select = (anecdoteId: string | null) => {
    setSelectedId(anecdoteId);
    replaceUrlParam(ANECDOTE_PARAM, anecdoteId);
  };

  const mayLeaveForm = (): boolean =>
    !isFormDirty || window.confirm("This form has unsaved changes. Leave anyway?");

  const selectAnecdote = (anecdoteId: string) => {
    if (!mayLeaveForm()) return;

    setIsCreating(false);
    setFormSession((session) => session + 1);
    select(anecdoteId);
  };

  const startCreating = () => {
    if (!mayLeaveForm()) return;

    setIsCreating(true);
    setFormSession((session) => session + 1);
    select(null);
  };

  const onSaved = (saved: AdminAnecdoteResponse) => {
    setIsCreating(false);
    select(saved.id);
  };

  const onDeleted = () => select(null);

  const selectedAnecdote = anecdotes.data?.find(({ id }) => id === selectedId);

  const total = anecdotes.data?.length ?? 0;
  const isSearching = found.length !== total;

  return (
    <>
      <AppHeader
        center={<WorkspaceSearch label="Search the Anecdotes" query={query} onSearch={search} />}
      />
      <main className="flex min-h-0 w-full flex-1 flex-col">
        {anecdotes.error ? <ErrorBanner message={anecdotes.error.message} /> : null}
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(20rem,1fr)] divide-x divide-zinc-200">
          <Column
            title={
              anecdotes.data === undefined
                ? "Anecdotes"
                : `Anecdotes · ${isSearching ? `${found.length} / ${total}` : total}`
            }
            isLoading={anecdotes.isPending}
            isEmpty={found.length === 0}
            emptyLabel={total === 0 ? "No Anecdote yet." : "No Anecdote matches this search."}
            create={{ label: "New Anecdote", onSelect: startCreating }}
          >
            {found.map(({ anecdote, textHighlights }) => (
              <Row
                key={anecdote.id}
                isSelected={anecdote.id === selectedId}
                onSelect={() => selectAnecdote(anecdote.id)}
                scrollsIntoView={anecdote.id === selectedId}
              >
                <AnecdoteThumbnail imageUrl={anecdote.imageUrl} />
                <span className="min-w-0 flex-1">
                  <AnecdoteText text={anecdote.text} highlights={textHighlights} />
                </span>
              </Row>
            ))}
          </Column>

          <Column
            title="Details"
            isEmpty={!isCreating && selectedAnecdote === undefined}
            emptyLabel="Select an Anecdote to see it here."
          >
            <div className="flex flex-col gap-5 p-4">
              <AnecdoteForm
                key={formSession}
                anecdote={selectedAnecdote}
                onDirtyChange={setIsFormDirty}
                onSaved={onSaved}
                onDeleted={onDeleted}
              />
            </div>
          </Column>
        </div>
      </main>
    </>
  );
};
