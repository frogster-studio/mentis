import { useDeleteThemeObject } from "../api";
import type { Theme, ThemeObject } from "../types";
import { DeletionDialog } from "./deletion-dialog";

const associationLabel = (count: number): string => {
  if (count === 0) return "Aucun thème ne lui est associé.";
  return count === 1
    ? "Il sera retiré du thème associé :"
    : `Il sera retiré des ${count} thèmes associés :`;
};

interface ThemeObjectDeleteDialogProps {
  themeObject: ThemeObject;
  themes: Theme[];
  onClose: () => void;
}

export const ThemeObjectDeleteDialog = ({
  themeObject,
  themes,
  onClose,
}: ThemeObjectDeleteDialogProps) => {
  const remove = useDeleteThemeObject();

  return (
    <DeletionDialog
      title={`Supprimer l’objet « ${themeObject.name} » ?`}
      confirmLabel="Supprimer"
      isBusy={remove.isPending}
      onDismiss={onClose}
      onConfirm={() => remove.mutate(themeObject.id, { onSuccess: onClose })}
    >
      <div className="flex flex-col gap-2 text-sm text-zinc-600">
        <p>Son image sera supprimée avec lui.</p>
        <p>{associationLabel(themes.length)}</p>
        {themes.length > 0 ? (
          <ul className="flex max-h-40 list-disc flex-col gap-1 overflow-y-auto pl-5 text-zinc-900">
            {themes.map(({ id, name }) => (
              <li key={id} className="wrap-anywhere">
                {name}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {remove.error ? (
        <p role="alert" className="text-red-600 text-sm">
          {remove.error.message}
        </p>
      ) : null}
    </DeletionDialog>
  );
};
