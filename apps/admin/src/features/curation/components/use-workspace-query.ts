import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { replaceUrlParam } from "../replace-url-param";

const QUERY_PARAM = "q";

// The query lives in the URL too, so a refresh or a return to the workspace keeps the search.
export const useWorkspaceQuery = () => {
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get(QUERY_PARAM) ?? "");

  const search = (next: string) => {
    setQuery(next);
    replaceUrlParam(QUERY_PARAM, next);
  };

  return { query, search };
};
