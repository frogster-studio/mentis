// The search and the selection share the query string, so each write keeps the other's param.
export function replaceUrlParam(name: string, value: string | null): void {
  const params = new URLSearchParams(window.location.search);
  if (value === null || value === "") params.delete(name);
  else params.set(name, value);
  const serialized = params.toString();
  const query = serialized === "" ? "" : `?${serialized}`;
  window.history.replaceState(null, "", `${window.location.pathname}${query}`);
}
