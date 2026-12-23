import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { ThemeObjectsWorkspace } from "@/features/curation/components/theme-objects-workspace";

export default function ThemeObjectsPage() {
  return (
    <Suspense fallback={<AppHeader />}>
      <ThemeObjectsWorkspace />
    </Suspense>
  );
}
