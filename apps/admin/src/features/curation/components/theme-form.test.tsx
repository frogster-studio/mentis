// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getFromApi, sendToApi } from "@/lib/api/client";
import type { Theme, ThemeObject } from "../types";
import { ThemeForm } from "./theme-form";

vi.mock("@/lib/api/client", () => ({
  getFromApi: vi.fn(),
  sendToApi: vi.fn(),
  deleteFromApi: vi.fn(),
}));

let root: Root;
let container: HTMLDivElement;
let themeObjects: () => Promise<ThemeObject[]>;
const dirtyChanged = vi.fn();

const themeObject = (index: number, name: string): ThemeObject => ({
  id: `6d2e0d3a-0000-4000-8000-00000000000${index}`,
  name,
  imageUrl: `https://images.example/theme-objects/${index}.webp`,
});
const ZEBRE = themeObject(1, "Zèbre");
const CHAT = themeObject(2, "chat");
const ECLAIR = themeObject(3, "Éclair");

const CATEGORY_ID = "3f1d0d3a-0000-4000-8000-000000000001";
const theme: Theme = {
  id: "5c2e0d3a-0000-4000-8000-000000000001",
  name: "Les Simpson",
  categoryId: CATEGORY_ID,
  image: "old.webp",
  wideImage: null,
  objectIds: [ZEBRE.id, CHAT.id],
  published: false,
  questionCount: 24,
  readyQuestionCount: 20,
};

const picker = () => container.querySelector("dialog") as HTMLDialogElement;
const searchBar = () =>
  picker().querySelector('[aria-label="Rechercher un objet"]') as HTMLInputElement;
const button = (label: string, within: ParentNode = container) =>
  Array.from(within.querySelectorAll("button")).find(
    (node) => node.textContent === label,
  ) as HTMLButtonElement;
const associatedNames = () =>
  Array.from(container.querySelectorAll("form li"), (node) => node.textContent);
const offeredNames = () => Array.from(picker().querySelectorAll("li"), (node) => node.textContent);
const pickedNames = () =>
  Array.from(picker().querySelectorAll('[aria-pressed="true"]'), (node) => node.textContent);

async function click(label: string, within: ParentNode = container) {
  await act(async () => button(label, within).click());
}
async function type(input: HTMLInputElement, value: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setValue?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function toggle(...names: string[]) {
  await click("Choisir les objets");
  for (const name of names) await click(name, picker());
  await click("Fermer", picker());
}
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

async function renderForm(edited?: Theme) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <ThemeForm
          theme={edited}
          categories={[]}
          selectedCategoryId={CATEGORY_ID}
          isCategoryLastPublishedTheme={false}
          onDirtyChange={dirtyChanged}
          onSaved={vi.fn()}
          onDeleted={vi.fn()}
        />
      </QueryClientProvider>,
    );
  });
  await settle();
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("localStorage", {
    getItem: vi.fn().mockReturnValue(null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
  themeObjects = async () => [ZEBRE, ECLAIR, CHAT];
  vi.mocked(getFromApi).mockImplementation(async (path) =>
    path === "/theme-objects" ? themeObjects() : { publicBaseUrl: "https://images.example/" },
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("the « Objets » field", () => {
  it("shows the associated thumbnails and names under the two image fields", async () => {
    await renderForm(theme);
    expect(associatedNames()).toEqual(["chat", "Zèbre"]);
    expect(container.querySelector("form li img")?.getAttribute("src")).toBe(CHAT.imageUrl);
    const text = container.textContent ?? "";
    expect(text.indexOf("Image secondaire")).toBeLessThan(text.indexOf("Objets"));
  });

  it("says when no Theme Object is associated", async () => {
    await renderForm({ ...theme, objectIds: [] });
    expect(container.textContent).toContain("Aucun objet associé.");
  });

  it("keeps the stored associations on SAVE when the Theme Objects fail to load", async () => {
    themeObjects = async () => {
      throw new Error("API injoignable");
    };
    vi.mocked(sendToApi).mockResolvedValueOnce({ ...theme, name: "Simpson" });
    await renderForm(theme);
    expect(container.textContent).toContain("Les objets n’ont pas pu être chargés.");
    expect(container.querySelector('form > [role="alert"]')?.textContent).toBe("API injoignable");
    expect(button("Choisir les objets").disabled).toBe(true);
    await type(container.querySelector('[aria-label="Name"]') as HTMLInputElement, "Simpson");
    await click("SAVE");
    expect(sendToApi).toHaveBeenCalledWith(
      "PATCH",
      `/themes/${theme.id}`,
      expect.objectContaining({ objectIds: theme.objectIds }),
      expect.anything(),
    );
  });
});

describe("the window", () => {
  it("offers every Theme Object, the associated ones pressed, and a single « Fermer »", async () => {
    await renderForm(theme);
    await click("Choisir les objets");
    expect(picker().open).toBe(true);
    expect(offeredNames()).toEqual(["chat", "Éclair", "Zèbre"]);
    expect(pickedNames()).toEqual(["chat", "Zèbre"]);
    const actions = Array.from(picker().querySelectorAll("button:not([aria-pressed])"));
    expect(actions.map((node) => node.textContent)).toEqual(["Fermer"]);
    await click("Fermer", picker());
    expect(picker()).toBeNull();
  });

  it("searches by name without belonging to the form Enter would submit", async () => {
    await renderForm(theme);
    await click("Choisir les objets");
    expect(searchBar().form).toBeNull();
    await type(searchBar(), "eclair");
    expect(offeredNames()).toEqual(["Éclair"]);
    await type(searchBar(), "girafe");
    expect(picker().textContent).toContain("Aucun objet ne correspond à la recherche.");
  });

  it("closes on Escape and keeps the toggles", async () => {
    await renderForm(theme);
    await click("Choisir les objets");
    await click("Éclair", picker());
    await act(async () => {
      picker().dispatchEvent(new Event("cancel", { cancelable: true }));
    });
    expect(picker()).toBeNull();
    expect(associatedNames()).toEqual(["chat", "Éclair", "Zèbre"]);
  });
});

describe("a toggle", () => {
  it("sends nothing, makes the form dirty, and toggling back makes it clean", async () => {
    await renderForm(theme);
    await toggle("Zèbre");
    expect(associatedNames()).toEqual(["chat"]);
    expect(dirtyChanged).toHaveBeenLastCalledWith(true);
    expect(button("SAVE").disabled).toBe(false);
    await toggle("Zèbre");
    expect(associatedNames()).toEqual(["chat", "Zèbre"]);
    expect(dirtyChanged).toHaveBeenLastCalledWith(false);
    expect(button("SAVE").disabled).toBe(true);
    expect(sendToApi).not.toHaveBeenCalled();
  });

  it("goes with SAVE, then the clean form shows the stored associations", async () => {
    vi.mocked(sendToApi).mockResolvedValueOnce({ ...theme, objectIds: [ECLAIR.id] });
    await renderForm(theme);
    await toggle("Zèbre", "Éclair");
    await click("SAVE");
    await settle();
    expect(sendToApi).toHaveBeenCalledExactlyOnceWith(
      "PATCH",
      `/themes/${theme.id}`,
      expect.objectContaining({ name: theme.name, objectIds: [CHAT.id, ECLAIR.id] }),
      expect.anything(),
    );
    expect(associatedNames()).toEqual(["Éclair"]);
    expect(dirtyChanged).toHaveBeenLastCalledWith(false);
  });

  it("goes with « Create Theme »", async () => {
    vi.mocked(sendToApi).mockResolvedValueOnce({ ...theme, objectIds: [ECLAIR.id] });
    await renderForm();
    await type(container.querySelector('[aria-label="Name"]') as HTMLInputElement, "Les Simpson");
    await toggle("Éclair");
    await click("Create Theme");
    expect(sendToApi).toHaveBeenCalledExactlyOnceWith(
      "POST",
      "/themes",
      expect.objectContaining({ name: "Les Simpson", objectIds: [ECLAIR.id] }),
      expect.anything(),
    );
  });

  it("outlives an image reset", async () => {
    vi.mocked(sendToApi).mockResolvedValueOnce({ ...theme, image: "default.webp" });
    await renderForm(theme);
    await toggle("Éclair");
    await click("Supprimer l’image");
    await click("Supprimer et réinitialiser");
    await settle();
    expect(container.textContent).toContain("image par défaut");
    expect(associatedNames()).toEqual(["chat", "Éclair", "Zèbre"]);
    expect(dirtyChanged).toHaveBeenLastCalledWith(true);
  });
});
