// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getFromApi } from "@/lib/api/client";
import type { Theme, ThemeObject } from "../types";
import { ThemeObjectsWorkspace } from "./theme-objects-workspace";

vi.mock("@/lib/api/client", () => ({ getFromApi: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

let root: Root;
let container: HTMLDivElement;
let themeObjects: () => Promise<ThemeObject[]>;
let themes: () => Promise<Theme[]>;

const themeObject = (index: number, name: string): ThemeObject => ({
  id: `6d2e0d3a-0000-4000-8000-00000000000${index}`,
  name,
  imageUrl: `https://images.example/theme-objects/${index}.webp`,
});
const ZEBRE = themeObject(1, "Zèbre");
const CHAT_10 = themeObject(2, "chat-10");
const ECLAIR = themeObject(3, "Éclair");
const CHAT_2 = themeObject(4, "chat-2");

const themeHolding = (index: number, objects: ThemeObject[]): Theme => ({
  id: `5c2e0d3a-0000-4000-8000-00000000000${index}`,
  name: `Thème ${index}`,
  categoryId: "3f1d0d3a-0000-4000-8000-000000000001",
  image: "default.webp",
  wideImage: null,
  objectIds: objects.map(({ id }) => id),
  published: false,
  questionCount: 0,
  readyQuestionCount: 0,
});

const cards = () => Array.from(container.querySelectorAll("li"));
const names = () => cards().map((card) => card.querySelector("p")?.textContent);
const card = (name: string) =>
  cards().find((node) => node.querySelector("p")?.textContent === name) as HTMLElement;
const text = () => container.textContent ?? "";
const searchBar = () =>
  container.querySelector('[aria-label="Rechercher un objet"]') as HTMLInputElement;

async function search(query: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setValue?.call(searchBar(), query);
    searchBar().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function renderWorkspace() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <ThemeObjectsWorkspace />
      </QueryClientProvider>,
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.history.replaceState(null, "", "/objects");
  themeObjects = async () => [ZEBRE, CHAT_10, ECLAIR, CHAT_2];
  themes = async () => [themeHolding(1, [ZEBRE, ECLAIR]), themeHolding(2, [ZEBRE])];
  vi.mocked(getFromApi).mockImplementation((path) =>
    path === "/theme-objects" ? themeObjects() : themes(),
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("the grid of Theme Objects", () => {
  it("follows the French alphabetical order", async () => {
    await renderWorkspace();
    expect(names()).toEqual(["chat-2", "chat-10", "Éclair", "Zèbre"]);
    expect(text()).toContain("Objets · 4");
  });

  it("shows each thumbnail uncropped with its number of Themes", async () => {
    await renderWorkspace();
    const thumbnail = card("Zèbre").querySelector("img");
    expect(thumbnail?.getAttribute("src")).toBe(ZEBRE.imageUrl);
    expect(thumbnail?.className).toContain("object-contain");
    expect(card("Zèbre").textContent).toContain("2 thèmes");
    expect(card("Éclair").textContent).toContain("1 thème");
    expect(card("Éclair").textContent).not.toContain("1 thèmes");
    expect(card("chat-2").textContent).toContain("Aucun thème");
  });
});

describe("the header search", () => {
  it("filters by name and writes the query in the URL", async () => {
    await renderWorkspace();
    await search("chat");
    expect(names()).toEqual(["chat-2", "chat-10"]);
    expect(text()).toContain("Objets · 2 / 4");
    expect(window.location.search).toBe("?q=chat");
    await search("");
    expect(names()).toHaveLength(4);
    expect(window.location.search).toBe("");
  });

  it("restores the query from the URL on a refresh", async () => {
    window.history.replaceState(null, "", "/objects?q=zebre");
    await renderWorkspace();
    expect(searchBar().value).toBe("zebre");
    expect(names()).toEqual(["Zèbre"]);
  });

  it("says when no Theme Object matches", async () => {
    await renderWorkspace();
    await search("girafe");
    expect(cards()).toHaveLength(0);
    expect(text()).toContain("Aucun objet ne correspond à la recherche.");
  });
});

describe("the other states", () => {
  it("shows the loading state until the Theme Objects arrive", async () => {
    themeObjects = () => new Promise(() => {});
    await renderWorkspace();
    expect(text()).toContain("Chargement…");
  });

  it("says when there is no Theme Object yet", async () => {
    themeObjects = async () => [];
    await renderWorkspace();
    expect(text()).toContain("Aucun objet pour l’instant.");
  });

  it("shows the error without claiming there is no Theme Object", async () => {
    themeObjects = () => Promise.reject(new Error("The API answered 500."));
    await renderWorkspace();
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("The API answered 500.");
    expect(text()).toContain("Les objets n’ont pas pu être chargés.");
    expect(text()).not.toContain("Aucun objet");
  });

  it("keeps the grid but claims no count when the Themes fail to load", async () => {
    themes = () => Promise.reject(new Error("The API answered 500."));
    await renderWorkspace();
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(names()).toHaveLength(4);
    expect(text()).not.toContain("Aucun thème");
  });
});
