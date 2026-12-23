import { useEffect, useRef, useState } from "react";

import { ApiError } from "@/lib/api/client";
import { useImportThemeObject, useThemeObjects } from "../api";
import { themeObjectFileError } from "../theme-object-file";

const TOO_MANY_REQUESTS = 429;
// The API blocks an Editor over the limit for one minute, without saying so in its answer.
const RATE_LIMIT_BLOCK_MS = 60_000;

interface RefusedFile {
  position: number;
  name: string;
  reason: string;
}

export interface ImportReport {
  total: number;
  settled: number;
  isRateLimited: boolean;
  refused: RefusedFile[];
}

const isRateLimit = (failure: unknown): boolean =>
  failure instanceof ApiError && failure.status === TOO_MANY_REQUESTS;

export const useThemeObjectImport = () => {
  const { mutateAsync: sendFile } = useImportThemeObject();
  const { refetch } = useThemeObjects();
  const [report, setReport] = useState<ImportReport | null>(null);
  const runningBatch = useRef<File[] | null>(null);
  const hasLeft = useRef(false);

  useEffect(() => {
    hasLeft.current = false;
    return () => {
      hasLeft.current = true;
    };
  }, []);

  const updateReport = (change: (current: ImportReport) => Partial<ImportReport>) =>
    setReport((current) => current && { ...current, ...change(current) });

  const waitForRateLimit = async () => {
    updateReport(() => ({ isRateLimited: true }));
    await new Promise((resolve) => setTimeout(resolve, RATE_LIMIT_BLOCK_MS));
    updateReport(() => ({ isRateLimited: false }));
  };

  const refusalOf = async (file: File): Promise<string | null> => {
    const fileError = await themeObjectFileError(file);
    if (fileError !== null) return fileError;
    while (!hasLeft.current) {
      try {
        await sendFile(file);
        return null;
      } catch (failure) {
        if (!isRateLimit(failure)) {
          return failure instanceof Error ? failure.message : "L’import a échoué. Réessayez.";
        }
        await waitForRateLimit();
      }
    }
    return null;
  };

  const settle = (file: File, reason: string | null) =>
    updateReport(({ settled, refused }) => ({
      settled: settled + 1,
      refused:
        reason === null ? refused : [...refused, { position: settled, name: file.name, reason }],
    }));

  const importFiles = async (files: File[]) => {
    if (files.length === 0) return;
    if (runningBatch.current !== null) {
      runningBatch.current.push(...files);
      updateReport(({ total }) => ({ total: total + files.length }));
      return;
    }

    const batch = [...files];
    runningBatch.current = batch;
    setReport({ total: files.length, settled: 0, isRateLimited: false, refused: [] });
    // Files dropped meanwhile join the batch, and this loop reaches them too.
    for (const file of batch) {
      if (hasLeft.current) break;
      settle(file, await refusalOf(file));
    }
    runningBatch.current = null;
    await refetch();
  };

  return {
    report,
    isImporting: report !== null && report.settled < report.total,
    importFiles,
    dismissReport: () => setReport(null),
  };
};
