import type { ThemeVisuals } from "./theme-visuals";

export type ThemeWithQuestionCount = ThemeVisuals & {
  id: string;
  slug: string;
  name: string;
  questionCount: number;
  wideImageUrl: string | null;
};
