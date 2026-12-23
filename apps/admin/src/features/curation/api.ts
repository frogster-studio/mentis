import {
  type AdminAnecdoteWrite,
  type AdminCategoryWrite,
  type AdminQuestionListResponse,
  type AdminQuestionWrite,
  type AdminThemeImageReset,
  type AdminThemeListResponse,
  type AdminThemeObjectListResponse,
  adminAnecdoteListResponseSchema,
  adminAnecdoteResponseSchema,
  adminCategoryListResponseSchema,
  adminCategoryResponseSchema,
  adminQuestionListResponseSchema,
  adminQuestionResponseSchema,
  adminThemeImageConfigSchema,
  adminThemeListResponseSchema,
  adminThemeObjectListResponseSchema,
  adminThemeObjectResponseSchema,
  adminThemeResponseSchema,
} from "@mentis/contracts/admin";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  deleteFromApi,
  getFromApi,
  postFileToApi,
  putFileToApi,
  sendToApi,
} from "@/lib/api/client";

import { sortThemeObjects } from "./sort-theme-objects";
import { saveThemeWithImages } from "./theme-image-upload";
import { themeObjectNameOf } from "./theme-object-file";

const curationKeys = {
  categories: ["curation", "categories"] as const,
  themes: ["curation", "themes"] as const,
  allQuestions: ["curation", "questions"] as const,
  questions: (themeId: string) => ["curation", "questions", themeId] as const,
  anecdotes: ["curation", "anecdotes"] as const,
  themeObjects: ["curation", "theme-objects"] as const,
};

export function useAnecdotes() {
  return useQuery({
    queryKey: curationKeys.anecdotes,
    queryFn: () => getFromApi("/anecdotes", adminAnecdoteListResponseSchema),
  });
}

type AuthoredAnecdote = { id?: string; anecdote: AdminAnecdoteWrite };

export function useSaveAnecdote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, anecdote }: AuthoredAnecdote) =>
      id === undefined
        ? sendToApi("POST", "/anecdotes", anecdote, adminAnecdoteResponseSchema)
        : sendToApi("PATCH", `/anecdotes/${id}`, anecdote, adminAnecdoteResponseSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: curationKeys.anecdotes }),
  });
}

export function useSaveAnecdoteImage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) =>
      putFileToApi(`/anecdotes/${id}/image`, file, adminAnecdoteResponseSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: curationKeys.anecdotes }),
  });
}

export function useDeleteAnecdote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteFromApi(`/anecdotes/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: curationKeys.anecdotes }),
  });
}

export function useThemeObjects() {
  return useQuery({
    queryKey: curationKeys.themeObjects,
    queryFn: () => getFromApi("/theme-objects", adminThemeObjectListResponseSchema),
    select: sortThemeObjects,
  });
}

export function useImportThemeObject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const query = new URLSearchParams({ name: themeObjectNameOf(file) });
      return postFileToApi(`/theme-objects?${query}`, file, adminThemeObjectResponseSchema);
    },
    // Added from the answer: a refetch per file would spend the API's rate limit twice as fast.
    onSuccess: (imported) =>
      queryClient.setQueryData<AdminThemeObjectListResponse>(
        curationKeys.themeObjects,
        (current) => current && [...current, imported],
      ),
  });
}

export function useDeleteThemeObject() {
  const queryClient = useQueryClient();
  // Its associations die with it in the DB, so the cached Themes are refetched too.
  return useMutation({
    mutationFn: (id: string) => deleteFromApi(`/theme-objects/${id}`),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: curationKeys.themeObjects }),
        queryClient.invalidateQueries({ queryKey: curationKeys.themes }),
      ]),
  });
}

export function useCategories() {
  return useQuery({
    queryKey: curationKeys.categories,
    queryFn: () => getFromApi("/categories", adminCategoryListResponseSchema),
  });
}

export function useThemes() {
  return useQuery({
    queryKey: curationKeys.themes,
    queryFn: () => getFromApi("/themes", adminThemeListResponseSchema),
  });
}

// The Search's corpus sits under the columns' key prefix, so a Question save refetches it with them.
export function useCatalogQuestions() {
  return useQuery({
    queryKey: curationKeys.allQuestions,
    queryFn: () => getFromApi("/questions", adminQuestionListResponseSchema),
  });
}

// Fetched on the Theme's first selection and kept, so walking back up a column never re-hits the wire.
export function useThemeQuestions(themeId: string | null) {
  return useQuery({
    queryKey: curationKeys.questions(themeId ?? ""),
    queryFn: () =>
      getFromApi("/questions", adminQuestionListResponseSchema, { themeId: themeId ?? "" }),
    enabled: themeId !== null,
  });
}

type AuthoredCategory = { id?: string; category: AdminCategoryWrite };

export function useSaveCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, category }: AuthoredCategory) =>
      id === undefined
        ? sendToApi("POST", "/categories", category, adminCategoryResponseSchema)
        : sendToApi("PATCH", `/categories/${id}`, category, adminCategoryResponseSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: curationKeys.categories }),
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteFromApi(`/categories/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: curationKeys.categories }),
  });
}

export function useSaveTheme() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveThemeWithImages,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: curationKeys.themes }),
  });
}

export function useStageTheme() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, published }: { id: string; published: boolean }) =>
      sendToApi("PATCH", `/themes/${id}/staging`, { published }, adminThemeResponseSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: curationKeys.themes }),
  });
}

export function useDeleteTheme() {
  const queryClient = useQueryClient();
  // The Theme's Questions die with it in the DB, so their cached column goes too.
  return useMutation({
    mutationFn: (id: string) => deleteFromApi(`/themes/${id}`),
    onSuccess: () => refetchCatalogColumns(queryClient),
  });
}

type AuthoredQuestion = { id?: string; question: AdminQuestionWrite };

// A Question can move Theme, so every cached column is refetched rather than patched in place.
async function refetchCatalogColumns(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: curationKeys.allQuestions }),
    queryClient.invalidateQueries({ queryKey: curationKeys.themes }),
  ]);
}

export function useSaveQuestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, question }: AuthoredQuestion) =>
      id === undefined
        ? sendToApi("POST", "/questions", question, adminQuestionResponseSchema)
        : sendToApi("PATCH", `/questions/${id}`, question, adminQuestionResponseSchema),
    onSuccess: () => refetchCatalogColumns(queryClient),
  });
}

type QuestionFlip = { id: string; themeId: string; readyToBePublished: boolean };

export function useStageQuestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, readyToBePublished }: QuestionFlip) =>
      sendToApi(
        "PATCH",
        `/questions/${id}/staging`,
        { readyToBePublished },
        adminQuestionResponseSchema,
      ),
    // Staging twenty Questions is twenty clicks, so the flip paints at once and the wire catches up.
    onMutate: async ({ id, themeId, readyToBePublished }) => {
      const questionsKey = curationKeys.questions(themeId);
      await Promise.all([
        queryClient.cancelQueries({ queryKey: questionsKey }),
        queryClient.cancelQueries({ queryKey: curationKeys.themes }),
      ]);
      const rolledBack = {
        questions: queryClient.getQueryData<AdminQuestionListResponse>(questionsKey),
        themes: queryClient.getQueryData<AdminThemeListResponse>(curationKeys.themes),
      };
      queryClient.setQueryData<AdminQuestionListResponse>(questionsKey, (current) =>
        current?.map((row) => (row.id === id ? { ...row, readyToBePublished } : row)),
      );
      queryClient.setQueryData<AdminThemeListResponse>(curationKeys.themes, (current) =>
        current?.map((row) =>
          row.id === themeId
            ? { ...row, readyQuestionCount: row.readyQuestionCount + (readyToBePublished ? 1 : -1) }
            : row,
        ),
      );
      return rolledBack;
    },
    onError: (_error, { themeId }, rolledBack) => {
      if (rolledBack === undefined) {
        return;
      }
      queryClient.setQueryData(curationKeys.questions(themeId), rolledBack.questions);
      queryClient.setQueryData(curationKeys.themes, rolledBack.themes);
    },
    onSettled: (_staged, _error, { themeId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: curationKeys.questions(themeId) }),
        queryClient.invalidateQueries({ queryKey: curationKeys.themes }),
      ]),
  });
}

export function useDeleteQuestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteFromApi(`/questions/${id}`),
    onSuccess: () => refetchCatalogColumns(queryClient),
  });
}

export function useThemeImageConfig() {
  return useQuery({
    queryKey: ["curation", "theme-image-config"],
    queryFn: () => getFromApi("/themes/image-config", adminThemeImageConfigSchema),
    staleTime: Infinity,
  });
}

export function useResetThemeImage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...reset }: AdminThemeImageReset & { id: string }) =>
      sendToApi("POST", `/themes/${id}/image/reset`, reset, adminThemeResponseSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: curationKeys.themes }),
  });
}
