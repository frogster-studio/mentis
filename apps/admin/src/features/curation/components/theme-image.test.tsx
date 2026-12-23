// @vitest-environment happy-dom
import { ThemeImageSlotEnum } from "@mentis/contracts/enums";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getFromApi, sendToApi } from "@/lib/api/client";
import { selectedImageError, WIDE_IMAGE_RULE } from "../image-rule";
import type { Theme } from "../types";
import { lossy } from "../webp-fixtures";
import { ImageDropZone } from "./image-drop-zone";
import { ImageField } from "./image-field";
import { ThemeForm } from "./theme-form";

vi.mock("@/lib/api/client", () => ({
  getFromApi: vi.fn(),
  sendToApi: vi.fn(),
  deleteFromApi: vi.fn(),
}));
vi.mock("../image-rule", async (original) => {
  const rule = await original<typeof import("../image-rule")>();
  return { ...rule, selectedImageError: vi.fn(rule.selectedImageError) };
});

let root: Root;
let container: HTMLDivElement;
const changed = vi.fn();
const reset = vi.fn();
const current: Theme = {
  id: "5c2e0d3a-0000-4000-8000-000000000001",
  name: "Les Simpson",
  categoryId: "3f1d0d3a-0000-4000-8000-000000000001",
  image: "old.webp",
  wideImage: null,
  objectIds: [],
  published: false,
  questionCount: 24,
  readyQuestionCount: 20,
};
const text = () => container.textContent ?? "";
const alert = () => container.querySelector('[role="alert"]')?.textContent;
const webp = (name: string) => new File([lossy(750, 1024)], name, { type: "image/webp" });
const wideWebp = (name: string) => new File([lossy(1600, 900)], name, { type: "image/webp" });
const zone = (index: number) =>
  container.querySelectorAll("fieldset")[index].parentElement as HTMLElement;
const patron = () => container.querySelector('fieldset [aria-hidden="true"]');
const download = (within: ParentNode = container) =>
  Array.from(within.querySelectorAll("a")).find(
    (node) => node.textContent === "Télécharger l’image",
  );
const button = (label: string, within: ParentNode = container) =>
  Array.from(within.querySelectorAll("button")).find(
    (node) => node.textContent === label,
  ) as HTMLButtonElement;
async function choose(file: File, within: ParentNode = container) {
  const input = within.querySelector("input[type=file]") as HTMLInputElement;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
async function click(label: string, within: ParentNode = container) {
  await act(async () => button(label, within).click());
}

function FieldHarness() {
  const [file, setFile] = useState<File | null>(null);
  return (
    <ImageField
      slot={ThemeImageSlotEnum.IMAGE}
      path="old.webp"
      publicBaseUrl="https://images.example/"
      file={file}
      isBusy={false}
      onFileChange={(next) => {
        changed(next);
        setFile(next);
      }}
      onReset={reset}
    />
  );
}
async function renderForm(theme: Theme = current) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <ThemeForm
          theme={theme}
          categories={[]}
          selectedCategoryId={current.categoryId}
          isCategoryLastPublishedTheme={false}
          onDirtyChange={changed}
          onSaved={vi.fn()}
          onDeleted={vi.fn()}
        />
      </QueryClientProvider>,
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("localStorage", {
    getItem: vi.fn().mockReturnValue(null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => `blob:${(blob as File).name}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.mocked(getFromApi).mockImplementation(async (path) =>
    path === "/theme-objects" ? [] : { publicBaseUrl: "https://images.example/" },
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("theme image field", () => {
  it("shows the existing image and filename", async () => {
    await act(async () => root.render(<FieldHarness />));
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://images.example/old.webp",
    );
    expect(text()).toContain("old.webp");
  });
  it("selects and cancels a local preview without uploading", async () => {
    await act(async () => root.render(<FieldHarness />));
    await choose(webp("new.webp"));
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:new.webp");
    expect(button("Supprimer l’image").disabled).toBe(true);
    expect(sendToApi).not.toHaveBeenCalled();
    await click("Annuler la sélection");
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://images.example/old.webp",
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:new.webp");
  });
  it("revokes previous previews when another image is selected and on unmount", async () => {
    await act(async () => root.render(<FieldHarness />));
    await choose(webp("one.webp"));
    await choose(webp("two.webp"));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:one.webp");
    await act(async () => root.render(null));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:two.webp");
  });
  it("shows drag feedback and accepts a dropped file", async () => {
    await act(async () => root.render(<FieldHarness />));
    const zone = container.querySelector("fieldset") as HTMLElement;
    await act(async () =>
      zone.dispatchEvent(new Event("dragenter", { bubbles: true, cancelable: true })),
    );
    expect(zone.dataset.dragging).toBe("true");
    expect(text()).toContain("Déposez votre image ici");
    const drop = new Event("drop", { bubbles: true, cancelable: true });
    const file = webp("drop.webp");
    Object.defineProperty(drop, "dataTransfer", { value: { files: [file] } });
    await act(async () => zone.dispatchEvent(drop));
    expect(zone.dataset.dragging).toBe("false");
    expect(changed).toHaveBeenCalledWith(file);
  });
  it("keeps drag feedback while moving over children and clears it on leaving", async () => {
    await act(async () => root.render(<FieldHarness />));
    const zone = container.querySelector("fieldset") as HTMLElement;
    for (const event of ["dragenter", "dragenter", "dragleave"])
      await act(async () =>
        zone.dispatchEvent(new Event(event, { bubbles: true, cancelable: true })),
      );
    expect(zone.dataset.dragging).toBe("true");
    await act(async () =>
      zone.dispatchEvent(new Event("dragleave", { bubbles: true, cancelable: true })),
    );
    expect(zone.dataset.dragging).toBe("false");
  });
  it("refuses a PNG with the format message and keeps the current preview", async () => {
    await act(async () => root.render(<FieldHarness />));
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    await choose(new File([png], "photo.png", { type: "image/png" }));
    expect(alert()).toBe("L’image doit être un fichier WebP.");
    expect(changed).not.toHaveBeenCalled();
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://images.example/old.webp",
    );
  });
  it("refuses a JPG with the format message", async () => {
    await act(async () => root.render(<FieldHarness />));
    await choose(
      new File([new Uint8Array([0xff, 0xd8, 0xff])], "photo.jpg", { type: "image/jpeg" }),
    );
    expect(alert()).toBe("L’image doit être un fichier WebP.");
    expect(changed).not.toHaveBeenCalled();
  });
  it("refuses a WebP that breaks the shared rule", async () => {
    await act(async () => root.render(<FieldHarness />));
    await choose(new File([lossy(700, 700)], "small.webp", { type: "image/webp" }));
    expect(alert()).toBe("L’image doit mesurer 750 × 1024 px.");
    expect(changed).not.toHaveBeenCalled();
  });
  it("ignores a slower validation for an earlier selection", async () => {
    let resolveFirst: (error: string | null) => void = () => {};
    vi.mocked(selectedImageError).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve;
      }),
    );
    await act(async () => root.render(<FieldHarness />));
    await choose(webp("one.webp"));
    await choose(webp("two.webp"));
    await act(async () => resolveFirst(null));
    expect(changed).toHaveBeenCalledTimes(1);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:two.webp");
  });
  it("states the shared rule and nothing else", async () => {
    await act(async () => root.render(<FieldHarness />));
    const hint = container.querySelector("button")?.getAttribute("aria-describedby") ?? "";
    const help = document.getElementById(hint);
    expect(help?.textContent).toBe("Image WebP · 750 × 1024 px · 200 Ko maximum.");
    expect(Array.from(help?.querySelectorAll("strong") ?? [], (node) => node.textContent)).toEqual([
      "WebP",
      "750 × 1024 px",
      "200 Ko",
    ]);
    expect(container.querySelector("input[type=file]")?.getAttribute("accept")).toBe(
      ".webp,image/webp",
    );
  });
  it("shows a legacy image whole inside a 750/1024 frame", async () => {
    await act(async () => root.render(<FieldHarness />));
    const image = container.querySelector("img") as HTMLImageElement;
    expect(image.classList).toContain("object-contain");
    expect(image.parentElement?.style.aspectRatio).toBe("750 / 1024");
  });
  it("shows the 750/1024 patron beside the image", async () => {
    await act(async () => root.render(<FieldHarness />));
    expect(container.querySelector("fieldset img")).not.toBeNull();
    expect(patron()?.textContent).toBe("7501024");
  });
  it("downloads the stored image under its own filename", async () => {
    await act(async () => root.render(<FieldHarness />));
    expect(download()?.getAttribute("href")).toBe(
      "https://images.example/old.webp?download=old.webp",
    );
  });
  it("never offers deletion for default.webp", async () => {
    await act(async () =>
      root.render(
        <ImageField
          slot={ThemeImageSlotEnum.IMAGE}
          path="default.webp"
          publicBaseUrl="https://images.example/"
          file={null}
          isBusy={false}
          onFileChange={changed}
          onReset={reset}
        />,
      ),
    );
    expect(button("Supprimer l’image")).toBeUndefined();
    expect(text()).toContain("image par défaut");
  });
});

describe("image drop zone under the Wide Image rule", () => {
  function WideZoneHarness({ imageUrl }: { imageUrl: string | null }) {
    const [file, setFile] = useState<File | null>(null);
    return (
      <ImageDropZone
        rule={WIDE_IMAGE_RULE}
        imageUrl={imageUrl}
        imageAlt="Image secondaire"
        file={file}
        isBusy={false}
        onFileChange={(next) => {
          changed(next);
          setFile(next);
        }}
      />
    );
  }

  it("accepts a 1600 × 900 WebP and previews it in a 16:9 frame", async () => {
    await act(async () => root.render(<WideZoneHarness imageUrl={null} />));
    const file = wideWebp("wide.webp");
    await choose(file);
    expect(changed).toHaveBeenCalledWith(file);
    const image = container.querySelector("fieldset img") as HTMLImageElement;
    expect(image.getAttribute("src")).toBe("blob:wide.webp");
    expect(image.parentElement?.style.aspectRatio).toBe("1600 / 900");
  });
  it("refuses a 750 × 1024 WebP with the Wide Image dimensions", async () => {
    await act(async () => root.render(<WideZoneHarness imageUrl={null} />));
    await choose(webp("portrait.webp"));
    expect(alert()).toBe("L’image doit mesurer 1600 × 900 px.");
    expect(changed).not.toHaveBeenCalled();
  });
  it("states the Wide Image rule in its help line", async () => {
    await act(async () => root.render(<WideZoneHarness imageUrl={null} />));
    const hint = container.querySelector("button")?.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(hint)?.textContent).toBe(
      "Image WebP · 1600 × 900 px · 400 Ko maximum.",
    );
  });
  it("shows the 1600/900 patron with and without an image", async () => {
    await act(async () => root.render(<WideZoneHarness imageUrl={null} />));
    expect(container.querySelector("fieldset img")).toBeNull();
    expect(patron()?.textContent).toBe("1600900");
    await act(async () =>
      root.render(<WideZoneHarness imageUrl="https://images.example/wide.webp" />),
    );
    expect(container.querySelector("fieldset img")).not.toBeNull();
    expect(patron()?.textContent).toBe("1600900");
  });
});

describe("reset confirmation", () => {
  it("shows the fallback preview and waits for explicit confirmation", async () => {
    await renderForm();
    await click("Supprimer l’image");
    expect(container.querySelector("dialog")?.open).toBe(true);
    expect(text()).toContain("supprimée de Supabase Storage");
    expect(container.querySelector("dialog img")?.getAttribute("src")).toBe(
      "https://images.example/default.webp",
    );
    expect(sendToApi).not.toHaveBeenCalled();
    await click("Annuler");
    expect(container.querySelector("dialog")).toBeNull();
  });
  it("prevents duplicate confirmations and shows the default after success", async () => {
    let finish: (value: unknown) => void = () => {};
    vi.mocked(sendToApi).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await renderForm();
    await click("Supprimer l’image");
    await click("Supprimer et réinitialiser");
    expect(sendToApi).toHaveBeenCalledOnce();
    expect(button("Suppression…").disabled).toBe(true);
    await act(async () => finish({ ...current, image: "default.webp" }));
    expect(text()).toContain("image par défaut");
    expect(container.querySelector("dialog")).toBeNull();
  });
  it("preserves the current image on reset failure", async () => {
    vi.mocked(sendToApi).mockRejectedValueOnce(new Error("Réinitialisation impossible"));
    await renderForm();
    await click("Supprimer l’image");
    await click("Supprimer et réinitialiser");
    expect(text()).toContain("Réinitialisation impossible");
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://images.example/old.webp",
    );
  });
});

describe("saving a replacement", () => {
  const upload = {
    path: `${current.id}/version/les-simpson.webp`,
    signedUrl: "https://storage.example/upload",
    token: "upload-token",
  };
  it("uploads only on SAVE, prevents duplicates and updates the preview after persistence", async () => {
    let finish: (value: unknown) => void = () => {};
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 200 })));
    vi.mocked(sendToApi)
      .mockResolvedValueOnce(upload)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
    await renderForm();
    await choose(webp("new.webp"));
    expect(sendToApi).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledWith(true);
    await click("SAVE");
    expect(sendToApi).toHaveBeenCalledTimes(2);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(button("Enregistrement…").disabled).toBe(true);
    expect(sendToApi).toHaveBeenLastCalledWith(
      "PATCH",
      `/themes/${current.id}`,
      expect.objectContaining({
        image: upload.path,
        expectedImage: "old.webp",
        imageUploadToken: "upload-token",
      }),
      expect.anything(),
    );
    await act(async () => finish({ ...current, image: upload.path }));
    expect(text()).toContain("Thème enregistré");
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      `https://images.example/${upload.path}`,
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:new.webp");
  });
  it("keeps the selection and old reference if the upload fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    vi.mocked(sendToApi).mockResolvedValueOnce(upload);
    await renderForm();
    await choose(webp("new.webp"));
    await click("SAVE");
    expect(sendToApi).toHaveBeenCalledOnce();
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:new.webp");
    expect(text()).toContain("old.webp");
    expect(text()).toContain("L’import a échoué");
  });
  it("keeps the selection if the database rejects the save", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 200 })));
    vi.mocked(sendToApi)
      .mockResolvedValueOnce(upload)
      .mockRejectedValueOnce(new Error("Database unavailable"));
    await renderForm();
    vi.mocked(getFromApi).mockResolvedValue([]);
    await choose(webp("new.webp"));
    await click("SAVE");
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:new.webp");
    expect(text()).toContain("old.webp");
    expect(button("SAVE").disabled).toBe(false);
  });
  it("offers cleanup retry while displaying the successfully saved replacement", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 200 })));
    vi.mocked(sendToApi)
      .mockResolvedValueOnce(upload)
      .mockResolvedValueOnce({ ...current, image: upload.path, cleanupTokens: ["cleanup-token"] });
    await renderForm();
    await choose(webp("new.webp"));
    await click("SAVE");
    expect(text()).toContain("suppression de l’ancienne image reste à terminer");
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      `https://images.example/${upload.path}`,
    );
    vi.mocked(sendToApi).mockResolvedValueOnce({ deleted: true });
    await click("Réessayer le nettoyage");
    expect(text()).toContain("Anciennes images supprimées");
  });
});

describe("the Wide Image zone", () => {
  const widePath = `${current.id}/version/les-simpson-wide.webp`;
  const withWideImage = { ...current, wideImage: widePath };
  const labels = () =>
    Array.from(container.querySelectorAll("form > div > span:first-child"), (node) => [
      node.firstChild?.textContent,
      node.querySelector("span")?.textContent,
    ]);

  it("stacks the main image above the secondary one, each with its subtitle", async () => {
    await renderForm();
    expect(labels()).toContainEqual(["Image principale", "visible sur l’application"]);
    expect(labels()).toContainEqual(["Image secondaire", "utile pour les réseaux sociaux"]);
    expect(text().indexOf("Image principale")).toBeLessThan(text().indexOf("Image secondaire"));
  });
  it("reads « Aucune image secondaire » and offers no deletion when the Theme has none", async () => {
    await renderForm();
    expect(zone(1).textContent).toContain("Aucune image secondaire");
    expect(zone(1).querySelector("img")).toBeNull();
    expect(button("Supprimer l’image", zone(1))).toBeUndefined();
    expect(download(zone(1))).toBeUndefined();
  });
  it("shows the stored Wide Image in a 16:9 frame", async () => {
    await renderForm(withWideImage);
    const image = zone(1).querySelector("img") as HTMLImageElement;
    expect(image.getAttribute("src")).toBe(`https://images.example/${widePath}`);
    expect(image.parentElement?.style.aspectRatio).toBe("1600 / 900");
  });
  it("marks the form dirty on a dropped 1600 × 900 WebP and stores it on SAVE", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 200 })));
    vi.mocked(sendToApi)
      .mockResolvedValueOnce({
        path: widePath,
        signedUrl: "https://storage.example/up",
        token: "t",
      })
      .mockResolvedValueOnce(withWideImage);
    await renderForm();
    await choose(wideWebp("wide.webp"), zone(1));
    expect(changed).toHaveBeenCalledWith(true);
    await click("SAVE");
    expect(sendToApi).toHaveBeenNthCalledWith(
      1,
      "POST",
      "/themes/image-upload-url",
      expect.objectContaining({ slot: "wideImage", expectedImage: null }),
      expect.anything(),
    );
    expect(sendToApi).toHaveBeenLastCalledWith(
      "PATCH",
      `/themes/${current.id}`,
      expect.objectContaining({
        image: "old.webp",
        wideImage: widePath,
        expectedWideImage: null,
        wideImageUploadToken: "t",
      }),
      expect.anything(),
    );
    expect(text()).toContain("Thème enregistré");
    expect(zone(1).querySelector("img")?.getAttribute("src")).toBe(
      `https://images.example/${widePath}`,
    );
  });
  it("deletes the Wide Image after a confirmation that shows no default image", async () => {
    vi.mocked(sendToApi).mockResolvedValueOnce({ ...withWideImage, wideImage: null });
    await renderForm(withWideImage);
    await click("Supprimer l’image", zone(1));
    const dialog = container.querySelector("dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain("Le thème n’aura plus d’image secondaire");
    expect(dialog.querySelector("img")).toBeNull();
    await click("Supprimer", dialog);
    expect(sendToApi).toHaveBeenCalledWith(
      "POST",
      `/themes/${current.id}/image/reset`,
      { slot: "wideImage", expectedImage: widePath },
      expect.anything(),
    );
    expect(container.querySelector("dialog")).toBeNull();
    expect(zone(1).textContent).toContain("Aucune image secondaire");
    expect(zone(1).querySelector("img")).toBeNull();
    expect(zone(0).querySelector("img")?.getAttribute("src")).toBe(
      "https://images.example/old.webp",
    );
  });
  it("keeps and retries the cleanup of a replaced Wide Image", async () => {
    const replacement = `${current.id}/next/les-simpson-wide.webp`;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 200 })));
    vi.mocked(sendToApi)
      .mockResolvedValueOnce({
        path: replacement,
        signedUrl: "https://storage.example/up",
        token: "t",
      })
      .mockResolvedValueOnce({
        ...current,
        wideImage: replacement,
        cleanupTokens: ["wide-cleanup"],
      });
    await renderForm(withWideImage);
    await choose(wideWebp("wide.webp"), zone(1));
    await click("SAVE");
    expect(text()).toContain("suppression de l’ancienne image reste à terminer");
    expect(localStorage.setItem).toHaveBeenCalledWith(
      `theme-image-cleanup:v1:${current.id}`,
      JSON.stringify(["wide-cleanup"]),
    );
    vi.mocked(sendToApi).mockResolvedValueOnce({ deleted: true });
    await click("Réessayer le nettoyage");
    expect(sendToApi).toHaveBeenLastCalledWith(
      "POST",
      "/themes/image-cleanup",
      { token: "wide-cleanup" },
      expect.anything(),
    );
    expect(text()).toContain("Anciennes images supprimées");
  });
});
