// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLeaveWarning } from "@/components/workspace-shell";
import { ApiError, deleteFromApi, getFromApi, postFileToApi } from "@/lib/api/client";
import type { Theme, ThemeObject } from "../types";
import { extended, lossy, webpFile } from "../webp-fixtures";
import { ThemeObjectsWorkspace } from "./theme-objects-workspace";

vi.mock("@/lib/api/client", async (original) => ({
  ...(await original<typeof import("@/lib/api/client")>()),
  getFromApi: vi.fn(),
  postFileToApi: vi.fn(),
  deleteFromApi: vi.fn(),
}));
vi.mock("@/components/workspace-shell", () => ({ useLeaveWarning: vi.fn() }));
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

const cards = () => Array.from(container.querySelectorAll("section li"));
const names = () => cards().map((card) => card.querySelector("p")?.textContent);
const card = (name: string) =>
  cards().find((node) => node.querySelector("p")?.textContent === name) as HTMLElement;
const text = () => container.textContent ?? "";
const button = (label: string) =>
  Array.from(container.querySelectorAll("button")).find(
    (node) => node.textContent === label || node.getAttribute("aria-label") === label,
  );
const searchBar = () =>
  container.querySelector('[aria-label="Rechercher un objet"]') as HTMLInputElement;

async function search(query: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setValue?.call(searchBar(), query);
    searchBar().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const settle = (milliseconds = 10) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, milliseconds));
  });

async function renderWorkspace() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <ThemeObjectsWorkspace />
      </QueryClientProvider>,
    );
  });
  await settle();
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
  vi.useRealTimers();
  vi.resetAllMocks();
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
    expect(button("Supprimer « Zèbre »")).toBeUndefined();
  });
});

describe("the deletion", () => {
  const dialog = () => container.querySelector("dialog");
  const namedThemes = () =>
    Array.from(dialog()?.querySelectorAll("li") ?? []).map((node) => node.textContent);
  const click = (label: string) => act(async () => button(label)?.click());

  it("offers a labelled bin button on hover and on keyboard focus", async () => {
    await renderWorkspace();
    const bin = button("Supprimer « Zèbre »");
    expect(bin?.title).toBe("Supprimer « Zèbre »");
    expect(bin?.className).toContain("group-hover:opacity-100");
    expect(bin?.className).toContain("focus-visible:opacity-100");
  });

  it("names every associated Theme, and sends nothing when cancelled", async () => {
    await renderWorkspace();
    await click("Supprimer « Zèbre »");
    expect(dialog()?.open).toBe(true);
    expect(dialog()?.textContent).toContain("Supprimer l’objet « Zèbre » ?");
    expect(namedThemes()).toEqual(["Thème 1", "Thème 2"]);

    await click("Annuler");
    expect(dialog()).toBeNull();
    expect(deleteFromApi).not.toHaveBeenCalled();
    expect(names()).toContain("Zèbre");
  });

  it("says when no Theme is associated", async () => {
    await renderWorkspace();
    await click("Supprimer « chat-2 »");
    expect(dialog()?.textContent).toContain("Aucun thème ne lui est associé.");
    expect(namedThemes()).toEqual([]);
  });

  it("deletes on confirm, then refreshes the grid and the Themes", async () => {
    let finish = () => {};
    vi.mocked(deleteFromApi).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await renderWorkspace();
    await click("Supprimer « Zèbre »");
    await click("Supprimer");
    await settle();
    expect(deleteFromApi).toHaveBeenCalledExactlyOnceWith(`/theme-objects/${ZEBRE.id}`);
    expect(button("Suppression…")?.disabled).toBe(true);
    expect(names()).toContain("Zèbre");

    vi.mocked(getFromApi).mockClear();
    themeObjects = async () => [CHAT_10, ECLAIR, CHAT_2];
    themes = async () => [themeHolding(1, [ECLAIR]), themeHolding(2, [])];
    finish();
    await settle();
    expect(dialog()).toBeNull();
    expect(names()).toEqual(["chat-2", "chat-10", "Éclair"]);
    expect(
      vi
        .mocked(getFromApi)
        .mock.calls.map(([path]) => path)
        .sort(),
    ).toEqual(["/theme-objects", "/themes"]);
  });

  it("keeps the Theme Object and shows the message on a failure, then allows a retry", async () => {
    vi.mocked(deleteFromApi).mockRejectedValueOnce(
      new ApiError(502, "Impossible de supprimer l’image. Réessayez."),
    );
    await renderWorkspace();
    await click("Supprimer « Zèbre »");
    await click("Supprimer");
    await settle();
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toBe(
      "Impossible de supprimer l’image. Réessayez.",
    );
    expect(names()).toContain("Zèbre");

    await click("Supprimer");
    await settle();
    expect(deleteFromApi).toHaveBeenCalledTimes(2);
    expect(dialog()).toBeNull();
  });
});

describe("the import", () => {
  const webp = (name: string) => webpFile(lossy(10, 10), undefined, name);
  const refusals = () =>
    Array.from(container.querySelectorAll("li"))
      .filter((node) => node.closest("section") === null)
      .map((node) => node.textContent);
  const status = () => container.querySelector('[role="status"]')?.textContent;
  const sentNames = () =>
    vi
      .mocked(postFileToApi)
      .mock.calls.map(([path]) => new URL(path, "https://admin.test").searchParams.get("name"));
  const lastLeaveWarning = () => vi.mocked(useLeaveWarning).mock.lastCall?.[0];

  const dragEvent = (type: string, files: File[], types = ["Files"]) =>
    Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
      dataTransfer: { files, types, dropEffect: "none" },
      relatedTarget: null,
    });

  async function drop(...files: File[]) {
    await act(async () => {
      document.body.dispatchEvent(dragEvent("drop", files));
    });
  }

  // Each answer is held until the test releases it, so an overlapping call would show.
  function holdAnswers() {
    const held: { resolve: (answer: ThemeObject) => void; reject: (failure: Error) => void }[] = [];
    vi.mocked(postFileToApi).mockImplementation(
      () => new Promise((resolve, reject) => held.push({ resolve: resolve as never, reject })),
    );
    return held;
  }

  let stored: ThemeObject[];

  beforeEach(() => {
    stored = [ZEBRE];
    themeObjects = async () => [...stored];
    themes = async () => [];
    vi.mocked(postFileToApi).mockImplementation(async (path) => {
      const name = new URL(path, "https://admin.test").searchParams.get("name") ?? "";
      const imported = themeObject(stored.length + 1, name === "Zèbre" ? "Zèbre-2" : name);
      stored.push(imported);
      return imported as never;
    });
  });

  it("imports the valid files of a mixed batch and lists the others with their reason", async () => {
    await renderWorkspace();
    await drop(
      webp("chat noir.webp"),
      new File(["png"], "photo.png", { type: "image/png" }),
      webpFile(extended(10, 10, 0x02), undefined, "danse.webp"),
      webp("Zèbre.webp"),
    );
    await settle();

    expect(sentNames()).toEqual(["chat noir", "Zèbre"]);
    expect(names()).toEqual(["chat noir", "Zèbre", "Zèbre-2"]);
    expect(text()).toContain("2 fichiers n’ont pas été importés");
    expect(refusals()).toEqual([
      "photo.png — L’image doit être un fichier WebP.",
      "danse.webp — L’image ne doit pas être animée.",
    ]);

    await act(async () => button("Fermer")?.click());
    expect(refusals()).toEqual([]);
  });

  it("sends one file at a time, shows the progress and takes files dropped meanwhile", async () => {
    const held = holdAnswers();
    await renderWorkspace();
    await drop(webp("a.webp"), webp("b.webp"));
    await settle();
    expect(sentNames()).toEqual(["a"]);
    expect(status()).toBe("Import en cours · 0 / 2");
    expect(lastLeaveWarning()).toContain("L’import est en cours");

    await drop(webp("c.webp"));
    await settle();
    expect(sentNames()).toEqual(["a"]);
    expect(status()).toBe("Import en cours · 0 / 3");

    held[0].resolve(themeObject(5, "a"));
    await settle();
    expect(sentNames()).toEqual(["a", "b"]);
    expect(status()).toBe("Import en cours · 1 / 3");
    expect(names()).toEqual(["a", "Zèbre"]);

    held[1].resolve(themeObject(6, "b"));
    await settle();
    held[2].resolve(themeObject(7, "c"));
    await settle();
    expect(status()).toBeUndefined();
    expect(lastLeaveWarning()).toBeNull();
  });

  it("waits a minute on a 429, then sends the same file again", async () => {
    vi.mocked(postFileToApi).mockRejectedValueOnce(new ApiError(429, "Too many requests"));
    await renderWorkspace();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await drop(webp("a.webp"), webp("b.webp"));
    await vi.waitUntil(() => status()?.includes("reprendra dans une minute"));

    await act(() => vi.advanceTimersByTimeAsync(59_000));
    expect(sentNames()).toEqual(["a"]);

    await act(() => vi.advanceTimersByTimeAsync(1_000));
    vi.useRealTimers();
    await settle();
    expect(sentNames()).toEqual(["a", "a", "b"]);
    expect(names()).toEqual(["a", "b", "Zèbre"]);
    expect(refusals()).toEqual([]);
  });

  it("lists a file the server failed on and moves on to the next", async () => {
    vi.mocked(postFileToApi).mockRejectedValueOnce(
      new ApiError(502, "Impossible d’enregistrer l’image. Réessayez."),
    );
    await renderWorkspace();
    await drop(webp("a.webp"), webp("b.webp"));
    await settle();
    expect(sentNames()).toEqual(["a", "b"]);
    expect(names()).toEqual(["b", "Zèbre"]);
    expect(text()).toContain("1 fichier n’a pas été importé");
    expect(refusals()).toEqual(["a.webp — Impossible d’enregistrer l’image. Réessayez."]);
  });

  it("abandons the remaining files once the Editor leaves the page", async () => {
    const held = holdAnswers();
    await renderWorkspace();
    await drop(webp("a.webp"), webp("b.webp"));
    await settle();
    await act(async () => root.render(null));
    held[0].resolve(themeObject(5, "a"));
    await settle();
    expect(sentNames()).toEqual(["a"]);
  });

  it("takes several files from the picker behind the + button", async () => {
    await renderWorkspace();
    const picker = container.querySelector("input[type=file]") as HTMLInputElement;
    const opened = vi.spyOn(picker, "click").mockImplementation(() => {});
    await act(async () => button("Importer des objets")?.click());
    expect(opened).toHaveBeenCalledOnce();
    expect(picker.multiple).toBe(true);

    Object.defineProperty(picker, "files", {
      configurable: true,
      value: [webp("a.webp"), webp("b.webp")],
    });
    await act(async () => {
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
    expect(names()).toEqual(["a", "b", "Zèbre"]);
  });

  it("invites the drop while files hover the page, and ignores dragged text", async () => {
    const drag = (event: Event) => act(async () => void document.body.dispatchEvent(event));
    await renderWorkspace();
    await drag(dragEvent("dragover", [], ["text/plain"]));
    expect(text()).not.toContain("Déposez vos images ici");
    const hover = dragEvent("dragover", []);
    await drag(hover);
    expect(hover.defaultPrevented).toBe(true);
    expect(text()).toContain("Déposez vos images ici");
    await drag(dragEvent("dragleave", []));
    expect(text()).not.toContain("Déposez vos images ici");
  });
});
