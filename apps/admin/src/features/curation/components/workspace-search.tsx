import { useRef } from "react";

import { CONTROL } from "./control";
import { useSearchShortcut } from "./use-search-shortcut";

interface WorkspaceSearchProps {
  label: string;
  query: string;
  onSearch: (query: string) => void;
}

export const WorkspaceSearch = ({ label, query, onSearch }: WorkspaceSearchProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  useSearchShortcut(inputRef);

  return (
    <div className="w-96">
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(event) => onSearch(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && onSearch("")}
        placeholder={label}
        aria-label={label}
        className={CONTROL}
      />
    </div>
  );
};
