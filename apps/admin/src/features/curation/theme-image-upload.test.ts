import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getFromApi, sendToApi } from "@/lib/api/client";
import { saveThemeWithImages } from "./theme-image-upload";
import { lossy, webpFile } from "./webp-fixtures";

vi.mock("@/lib/api/client", () => ({ getFromApi: vi.fn(), sendToApi: vi.fn() }));
const theme = {
  name: "Les Simpson",
  categoryId: "category",
  image: "old.webp",
  wideImage: null,
  expectedImage: "old.webp",
};
const upload = {
  path: "theme/version/les-simpson.webp",
  signedUrl: "https://storage.example/signed",
  token: "authorization",
};
const wideUpload = {
  path: "theme/version/les-simpson-wide.webp",
  signedUrl: "https://storage.example/signed-wide",
  token: "wide-authorization",
};
const stored = { ...theme, id: "theme", image: upload.path, published: false };
const imageFile = () => new File(["webp"], "new.webp");

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 200 })));
});
afterEach(() => vi.unstubAllGlobals());

describe("upload", () => {
  it("puts the dropped file on the signed URL exactly as dropped", async () => {
    const file = webpFile(lossy(750, 1024));
    vi.mocked(sendToApi).mockResolvedValueOnce(upload).mockResolvedValueOnce(stored);
    await saveThemeWithImages({ id: "theme", theme, files: { image: file } });
    expect(fetch).toHaveBeenCalledWith(
      upload.signedUrl,
      expect.objectContaining({
        method: "PUT",
        headers: { "content-type": "image/webp" },
        body: file,
      }),
    );
  });
});

describe("one write for both images", () => {
  it("uploads both files to their slots, then sends one PATCH carrying both paths", async () => {
    vi.mocked(sendToApi)
      .mockResolvedValueOnce(upload)
      .mockResolvedValueOnce(wideUpload)
      .mockResolvedValueOnce(stored);
    await saveThemeWithImages({
      id: "theme",
      theme,
      files: { image: imageFile(), wideImage: imageFile() },
    });
    expect(
      vi.mocked(sendToApi).mock.calls.map(([method, path, body]) => [method, path, body]),
    ).toEqual([
      [
        "POST",
        "/themes/image-upload-url",
        { slot: "image", themeId: "theme", name: theme.name, expectedImage: "old.webp" },
      ],
      [
        "POST",
        "/themes/image-upload-url",
        { slot: "wideImage", themeId: "theme", name: theme.name, expectedImage: null },
      ],
      [
        "PATCH",
        "/themes/theme",
        {
          ...theme,
          image: upload.path,
          imageUploadToken: upload.token,
          wideImage: wideUpload.path,
          wideImageUploadToken: wideUpload.token,
        },
      ],
    ]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("uploads only the Wide Image and leaves the Theme Image fields as they are", async () => {
    vi.mocked(sendToApi).mockResolvedValueOnce(wideUpload).mockResolvedValueOnce(stored);
    await saveThemeWithImages({ id: "theme", theme, files: { wideImage: imageFile() } });
    expect(sendToApi).toHaveBeenCalledTimes(2);
    expect(sendToApi).toHaveBeenNthCalledWith(
      1,
      "POST",
      "/themes/image-upload-url",
      expect.objectContaining({ slot: "wideImage", expectedImage: null }),
      expect.anything(),
    );
    expect(sendToApi).toHaveBeenLastCalledWith(
      "PATCH",
      "/themes/theme",
      { ...theme, wideImage: wideUpload.path, wideImageUploadToken: wideUpload.token },
      expect.anything(),
    );
  });
  it("sends a single PATCH and uploads nothing without a file", async () => {
    vi.mocked(sendToApi).mockResolvedValueOnce(stored);
    await saveThemeWithImages({ id: "theme", theme, files: {} });
    expect(sendToApi).toHaveBeenCalledOnce();
    expect(sendToApi).toHaveBeenCalledWith("PATCH", "/themes/theme", theme, expect.anything());
    expect(fetch).not.toHaveBeenCalled();
  });
  it("files both uploads of a new Theme under the id its first upload minted", async () => {
    vi.mocked(sendToApi)
      .mockResolvedValueOnce(upload)
      .mockResolvedValueOnce(wideUpload)
      .mockResolvedValueOnce(stored);
    const blank = { ...theme, image: "default.webp", expectedImage: undefined };
    await saveThemeWithImages({
      theme: blank,
      files: { image: imageFile(), wideImage: imageFile() },
    });
    expect(sendToApi).toHaveBeenNthCalledWith(
      2,
      "POST",
      "/themes/image-upload-url",
      expect.objectContaining({ slot: "wideImage", newThemeId: "theme", expectedImage: null }),
      expect.anything(),
    );
    expect(sendToApi).toHaveBeenLastCalledWith(
      "POST",
      "/themes",
      expect.objectContaining({ image: upload.path, wideImage: wideUpload.path }),
      expect.anything(),
    );
  });
});

describe("interrupted replacement", () => {
  it("recovers a committed save whose response was lost, then cleans up", async () => {
    vi.mocked(sendToApi)
      .mockResolvedValueOnce(upload)
      .mockRejectedValueOnce(new TypeError("network interrupted"))
      .mockResolvedValueOnce({ deleted: true });
    vi.mocked(getFromApi).mockResolvedValue([stored]);
    expect(
      await saveThemeWithImages({ id: "theme", theme, files: { image: imageFile() } }),
    ).toEqual(stored);
    expect(sendToApi).toHaveBeenLastCalledWith(
      "POST",
      "/themes/image-cleanup",
      { token: upload.token },
      expect.anything(),
    );
  });
  it("does not try to clean up the default after recovering a replacement", async () => {
    vi.mocked(sendToApi)
      .mockResolvedValueOnce(upload)
      .mockRejectedValueOnce(new TypeError("network interrupted"));
    vi.mocked(getFromApi).mockResolvedValue([stored]);
    expect(
      await saveThemeWithImages({
        id: "theme",
        theme: { ...theme, image: "default.webp", expectedImage: "default.webp" },
        files: { image: imageFile() },
      }),
    ).toEqual(stored);
    expect(sendToApi).toHaveBeenCalledTimes(2);
  });
  it("returns a retry token if cleanup fails after recovering the saved reference", async () => {
    vi.mocked(sendToApi)
      .mockResolvedValueOnce(upload)
      .mockRejectedValueOnce(new TypeError("network interrupted"))
      .mockRejectedValueOnce(new Error("Storage offline"));
    vi.mocked(getFromApi).mockResolvedValue([stored]);
    expect(
      await saveThemeWithImages({ id: "theme", theme, files: { image: imageFile() } }),
    ).toEqual({ ...stored, cleanupTokens: [upload.token] });
  });
  it("does not delete anything when the commit outcome cannot be established", async () => {
    vi.mocked(sendToApi)
      .mockResolvedValueOnce(upload)
      .mockRejectedValueOnce(new TypeError("network interrupted"));
    vi.mocked(getFromApi).mockRejectedValueOnce(new TypeError("still offline"));
    await expect(
      saveThemeWithImages({ id: "theme", theme, files: { image: imageFile() } }),
    ).rejects.toThrow("network interrupted");
    expect(sendToApi).toHaveBeenCalledTimes(2);
  });
  it("does not write the database if the upload loses its connection", async () => {
    vi.mocked(sendToApi).mockResolvedValueOnce(upload);
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("offline"));
    await expect(
      saveThemeWithImages({ id: "theme", theme, files: { image: imageFile() } }),
    ).rejects.toThrow("Connexion interrompue");
    expect(sendToApi).toHaveBeenCalledTimes(1);
  });
  it("recovers a lost write by the Wide Image path, with no previous Wide Image to clean", async () => {
    const wideStored = { ...theme, id: "theme", wideImage: wideUpload.path, published: false };
    vi.mocked(sendToApi)
      .mockResolvedValueOnce(wideUpload)
      .mockRejectedValueOnce(new TypeError("network interrupted"));
    vi.mocked(getFromApi).mockResolvedValue([wideStored]);
    expect(
      await saveThemeWithImages({ id: "theme", theme, files: { wideImage: imageFile() } }),
    ).toEqual(wideStored);
    expect(sendToApi).toHaveBeenCalledTimes(2);
  });
  it("cleans both replaced images after recovering, keeping a token for each failed deletion", async () => {
    const replaced = { ...theme, wideImage: "old-wide.webp", expectedWideImage: "old-wide.webp" };
    const bothStored = { ...stored, wideImage: wideUpload.path };
    vi.mocked(sendToApi)
      .mockResolvedValueOnce(upload)
      .mockResolvedValueOnce(wideUpload)
      .mockRejectedValueOnce(new TypeError("network interrupted"))
      .mockResolvedValueOnce({ deleted: true })
      .mockRejectedValueOnce(new Error("Storage offline"));
    vi.mocked(getFromApi).mockResolvedValue([bothStored]);
    expect(
      await saveThemeWithImages({
        id: "theme",
        theme: replaced,
        files: { image: imageFile(), wideImage: imageFile() },
      }),
    ).toEqual({ ...bothStored, cleanupTokens: [wideUpload.token] });
    expect(sendToApi).toHaveBeenCalledWith(
      "POST",
      "/themes/image-cleanup",
      { token: upload.token },
      expect.anything(),
    );
  });
});
