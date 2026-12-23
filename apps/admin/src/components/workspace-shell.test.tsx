import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { WorkspaceShell } from "./workspace-shell";

vi.mock("next/navigation", () => ({ usePathname: () => "/objects" }));

it("links the rail to the Objets page, current on that page alone", () => {
  const links = renderToStaticMarkup(<WorkspaceShell />).match(/<a [^>]*>/g) ?? [];
  const current = links.filter((link) => link.includes('aria-current="page"'));
  expect(current).toHaveLength(1);
  expect(current[0]).toContain('href="/objects"');
  expect(current[0]).toContain('aria-label="Objets"');
});
