import type { ImportReport } from "./use-theme-object-import";

const refusedLabel = (count: number): string =>
  count === 1 ? "1 fichier n’a pas été importé" : `${count} fichiers n’ont pas été importés`;

interface ThemeObjectImportReportProps {
  report: ImportReport;
  isImporting: boolean;
  onDismiss: () => void;
}

export const ThemeObjectImportReport = ({
  report: { total, settled, isRateLimited, refused },
  isImporting,
  onDismiss,
}: ThemeObjectImportReportProps) => {
  if (!isImporting && refused.length === 0) return null;

  return (
    <div className="flex shrink-0 flex-col gap-3 border-zinc-200 border-b px-6 py-4 text-sm">
      {isImporting ? (
        <div className="flex items-center gap-4 text-zinc-600">
          <progress
            aria-label="Import des objets"
            value={settled}
            max={total}
            className="h-1.5 w-48 accent-sky-600"
          />
          <p role="status">
            {`Import en cours · ${settled} / ${total}`}
            {isRateLimited ? " · Trop de requêtes, l’import reprendra dans une minute." : null}
          </p>
        </div>
      ) : null}
      {refused.length > 0 ? (
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p role="alert" className="text-red-700">
              {refusedLabel(refused.length)}
            </p>
            <ul className="mt-2 flex max-h-40 flex-col gap-1 overflow-y-auto text-zinc-600">
              {refused.map(({ position, name, reason }) => (
                <li key={position} className="wrap-anywhere">
                  <span className="text-zinc-900">{name}</span> — {reason}
                </li>
              ))}
            </ul>
          </div>
          {isImporting ? null : (
            <button
              type="button"
              onClick={onDismiss}
              className="shrink-0 text-zinc-500 transition-colors hover:text-zinc-900"
            >
              Fermer
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
};
