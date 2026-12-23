import { useThemeObjects } from "../api";
import { Field } from "./field";
import { ThemeObjectThumbnail } from "./theme-object-thumbnail";
import { TonalButton } from "./tonal-button";

interface ThemeObjectsFieldProps {
  objectIds: string[];
  isBusy: boolean;
  onChoose: () => void;
}

export const ThemeObjectsField = ({ objectIds, isBusy, onChoose }: ThemeObjectsFieldProps) => {
  const themeObjects = useThemeObjects();
  const associated = themeObjects.data?.filter(({ id }) => objectIds.includes(id));

  const emptyLabel = () => {
    if (themeObjects.isPending) return "Chargement…";
    return associated === undefined
      ? "Les objets n’ont pas pu être chargés."
      : "Aucun objet associé.";
  };

  return (
    <Field label="Objets">
      <div className="flex flex-col items-start gap-3">
        {associated?.length ? (
          <ul className="grid w-full grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-3">
            {associated.map(({ id, name, imageUrl }) => (
              <li key={id} className="flex min-w-0 flex-col gap-1">
                <ThemeObjectThumbnail imageUrl={imageUrl} />
                <span className="wrap-anywhere text-xs">{name}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-zinc-500">{emptyLabel()}</p>
        )}
        <TonalButton
          type="button"
          isDisabled={isBusy || themeObjects.data === undefined}
          onClick={onChoose}
        >
          Choisir les objets
        </TonalButton>
      </div>
    </Field>
  );
};
