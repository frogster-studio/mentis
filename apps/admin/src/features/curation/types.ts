import type {
  AdminAnecdoteListResponse,
  AdminCategoryListResponse,
  AdminQuestionListResponse,
  AdminThemeListResponse,
  AdminThemeObjectListResponse,
} from "@mentis/contracts/admin";

export type Category = AdminCategoryListResponse[number];
export type Theme = AdminThemeListResponse[number];
export type Question = AdminQuestionListResponse[number];
export type Anecdote = AdminAnecdoteListResponse[number];
export type ThemeObject = AdminThemeObjectListResponse[number];

export type Authoring = "category" | "theme" | "question" | null;
