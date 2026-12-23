import {
  adminThemeObjectListResponseSchema,
  adminThemeObjectResponseSchema,
} from "@mentis/contracts/admin";
import { errorResponseSchema } from "@mentis/contracts/shared";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import { getDataSourceToken } from "@nestjs/typeorm";
import { createLocalJWKSet, exportJWK, generateKeyPair, type JWTPayload, SignJWT } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ENV } from "../../_config/env.config";
import { SUPABASE } from "../../_config/supabase.config";
import { ThemeObjectEntity } from "../../_database/entities/theme-object.entity";
import { stubDataSource, testEnv } from "../../_tests/test-env";
import { AppModule } from "../../app.module";
import { JWKS } from "../../auth/jwks";
import { configureApp, NEST_OPTIONS } from "../../bootstrap";
import { ANECDOTE_IMAGE_BODY_LIMIT, THEME_OBJECT_BODY_LIMIT } from "../modules/curation.module";
import { CurationRepository } from "../repositories/curation.repository";
import { THEME_OBJECTS_BUCKET } from "../utils/theme-object-image-url";
import { extended, lossless, lossy, png } from "./webp-fixtures";

const PLAYER_ID = "11111111-1111-4111-8111-111111111111";
const EDITOR_ID = "22222222-2222-4222-8222-222222222222";
const CHAT = "4d5e0d3a-0000-4000-8000-000000000001";
const LUNE = "4d5e0d3a-0000-4000-8000-000000000003";
const UNKNOWN_THEME_OBJECT = "4d5e0d3a-0000-4000-8000-00000000ffff";
const IMPORTED = "4d5e0d3a-0000-4000-8000-000000000002";
const PUBLIC_BUCKET_URL = `${testEnv.SUPABASE_URL}/storage/v1/object/public/${THEME_OBJECTS_BUCKET}/`;

const themeObject = (id: string, name: string): ThemeObjectEntity =>
  Object.assign(new ThemeObjectEntity(), { id, name, image: `${id}.webp` });

const storedThemeObjects = [themeObject(CHAT, "chat")];

const FILE = lossless(320, 97);

let liveThemeObjects: ThemeObjectEntity[] = [];
let uploads: { bucket: string; path: string; bytes: Buffer; contentType?: string }[] = [];
let removals: { bucket: string; paths: string[] }[] = [];
let events: string[] = [];
let failUpload = false;
let failRowDeletion = false;
let answerRemoval: () => Promise<{ error: Error | null }> = async () => ({ error: null });

// Stands in for Postgres at the repository seam: the SQL itself is proven by the live smoke.
const fakeCurationRepository = {
  async listThemeObjects() {
    return liveThemeObjects;
  },
  async createThemeObject(imported) {
    const created = Object.assign(new ThemeObjectEntity(), imported, { id: IMPORTED });
    liveThemeObjects = [...liveThemeObjects, created];
    return created;
  },
  async findThemeObject(id) {
    return liveThemeObjects.find((row) => row.id === id) ?? null;
  },
  async deleteThemeObject(id) {
    if (failRowDeletion) throw new Error("database down");
    if (!liveThemeObjects.some((row) => row.id === id)) return false;
    events.push("delete");
    liveThemeObjects = liveThemeObjects.filter((row) => row.id !== id);
    return true;
  },
} satisfies Pick<
  CurationRepository,
  "listThemeObjects" | "createThemeObject" | "findThemeObject" | "deleteThemeObject"
>;

const stubSupabase = {
  storage: {
    from: (bucket: string) => ({
      upload: async (path: string, bytes: Buffer, options: { contentType?: string }) => {
        if (failUpload) return { data: null, error: new Error("storage down") };
        uploads.push({ bucket, path, bytes, contentType: options.contentType });
        return { data: { path }, error: null };
      },
      remove: (paths: string[]) => {
        events.push("remove");
        removals.push({ bucket, paths });
        return answerRemoval();
      },
    }),
  },
};

type ImportOptions = { token: string | null; contentType: string };

let app: NestExpressApplication;
let baseUrl: string;
let playerToken: string;
let editorToken: string;

const importFile = (
  query: string,
  body: Buffer,
  { token = editorToken, contentType = "image/webp" }: Partial<ImportOptions> = {},
): Promise<Response> =>
  fetch(`${baseUrl}/admin/theme-objects${query}`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
    },
    body: new Uint8Array(body),
  });

const request = (
  method: "GET" | "DELETE",
  path: string,
  token: string | null = editorToken,
): Promise<Response> =>
  fetch(`${baseUrl}/admin/theme-objects${path}`, {
    method,
    headers: token === null ? {} : { Authorization: `Bearer ${token}` },
  });

beforeEach(() => {
  liveThemeObjects = [...storedThemeObjects];
  uploads = [];
  removals = [];
  events = [];
  failUpload = false;
  failRowDeletion = false;
  answerRemoval = async () => ({ error: null });
});

beforeAll(async () => {
  const signingKey = await generateKeyPair("ES256", { extractable: true });
  const publicJwk = { ...(await exportJWK(signingKey.publicKey)), alg: "ES256", kid: "test-key" };
  const mint = (sub: string, appMetadata: JWTPayload): Promise<string> =>
    new SignJWT({
      iss: `${testEnv.SUPABASE_URL}/auth/v1`,
      aud: "authenticated",
      sub,
      role: "authenticated",
      app_metadata: appMetadata,
    } satisfies JWTPayload)
      .setProtectedHeader({ alg: "ES256", kid: "test-key" })
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(signingKey.privateKey);
  playerToken = await mint(PLAYER_ID, { provider: "google" });
  editorToken = await mint(EDITOR_ID, { provider: "email", role: "editor" });

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV)
    .useValue(testEnv)
    .overrideProvider(getDataSourceToken())
    .useValue(stubDataSource)
    .overrideProvider(CurationRepository)
    .useValue(fakeCurationRepository)
    .overrideProvider(SUPABASE)
    .useValue(stubSupabase)
    .overrideProvider(JWKS)
    .useValue(createLocalJWKSet({ keys: [publicJwk] }))
    .compile();
  app = moduleRef.createNestApplication<NestExpressApplication>(NEST_OPTIONS);
  configureApp(app);
  await app.listen(0);
  baseUrl = await app.getUrl();
});

afterAll(async () => {
  await app.close();
});

describe("POST /admin/theme-objects e2e", () => {
  it("without a token → 401 UNAUTHENTICATED", async () => {
    const response = await importFile("?name=lune", FILE, { token: null });

    expect(response.status).toBe(401);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("UNAUTHENTICATED");
  });

  it("with a player token → 403 FORBIDDEN", async () => {
    const response = await importFile("?name=lune", FILE, { token: playerToken });

    expect(response.status).toBe(403);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("FORBIDDEN");
  });

  it("stores the received bytes at a path free of the name and answers the Theme Object", async () => {
    const response = await importFile(`?name=${encodeURIComponent("Clé de sol")}`, FILE);

    expect(response.status).toBe(201);
    expect(uploads).toEqual([
      {
        bucket: THEME_OBJECTS_BUCKET,
        path: expect.stringMatching(/^[0-9a-f-]{36}\.webp$/),
        bytes: FILE,
        contentType: "image/webp",
      },
    ]);
    expect(await response.json()).toEqual({
      id: IMPORTED,
      name: "Clé de sol",
      imageUrl: `${PUBLIC_BUCKET_URL}${uploads[0].path}`,
    });
    expect(liveThemeObjects.at(-1)).toMatchObject({ name: "Clé de sol", image: uploads[0].path });
  });

  it.each([
    ["a tiny lossy", lossy(1, 1)],
    ["a wide extended", extended(5000, 40)],
  ])("accepts %s WebP: no dimensions are required", async (_, file) => {
    expect((await importFile("?name=lune", file)).status).toBe(201);
  });

  it("reads the file itself, never its Content-Type", async () => {
    const response = await importFile("?name=lune", FILE, { contentType: "text/plain" });

    expect(response.status).toBe(201);
    expect(uploads[0]).toMatchObject({ bytes: FILE, contentType: "image/webp" });
  });

  it("a taken name → 201 under the next free name", async () => {
    const names: string[] = [];
    for (const name of ["chat", "Chat"]) {
      const response = await importFile(`?name=${name}`, FILE);
      expect(response.status).toBe(201);
      names.push(adminThemeObjectResponseSchema.parse(await response.json()).name);
    }

    expect(names).toEqual(["chat-2", "Chat-3"]);
  });

  it.each([
    ["a PNG", png, "L’image doit être un fichier WebP."],
    ["an empty body", Buffer.alloc(0), "L’image doit être un fichier WebP."],
    ["an animated WebP", extended(320, 97, 0x02), "L’image ne doit pas être animée."],
  ])("with %s → 400 VALIDATION_FAILED in French, nothing stored", async (_, body, message) => {
    const response = await importFile("?name=lune", body);

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(await response.json())).toMatchObject({
      code: "VALIDATION_FAILED",
      message,
    });
    expect(uploads).toEqual([]);
    expect(liveThemeObjects).toEqual(storedThemeObjects);
  });

  it.each([
    ["no name", ""],
    ["an empty name", "?name="],
    ["a name over 200 characters", `?name=${"a".repeat(201)}`],
  ])("with %s → 400 VALIDATION_FAILED, nothing stored", async (_, query) => {
    const response = await importFile(query, FILE);

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("VALIDATION_FAILED");
    expect(uploads).toEqual([]);
  });

  it("above 4 194 304 bytes → 413 PAYLOAD_TOO_LARGE envelope, nothing stored", async () => {
    const oversize = Buffer.concat([FILE, Buffer.alloc(THEME_OBJECT_BODY_LIMIT)]);
    const response = await importFile("?name=lune", oversize);

    expect(response.status).toBe(413);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("PAYLOAD_TOO_LARGE");
    expect(uploads).toEqual([]);
  });

  it("stores a WebP of exactly 4 194 304 bytes", async () => {
    const atTheCap = Buffer.concat([FILE, Buffer.alloc(THEME_OBJECT_BODY_LIMIT - FILE.length)]);

    expect((await importFile("?name=lune", atTheCap)).status).toBe(201);
    expect(uploads[0].bytes.equals(atTheCap)).toBe(true);
  });

  it("leaves the Anecdote Image route its own lower limit", async () => {
    const response = await fetch(`${baseUrl}/admin/anecdotes/${CHAT}/image`, {
      method: "PUT",
      headers: { "content-type": "image/webp", Authorization: `Bearer ${editorToken}` },
      body: new Uint8Array(ANECDOTE_IMAGE_BODY_LIMIT + 1),
    });

    expect(response.status).toBe(413);
  });

  it("a failed upload → 502 in French, no row", async () => {
    failUpload = true;
    const response = await importFile("?name=lune", FILE);

    expect(response.status).toBe(502);
    expect(errorResponseSchema.parse(await response.json()).message).toBe(
      "Impossible d’enregistrer l’image. Réessayez.",
    );
    expect(liveThemeObjects).toEqual(storedThemeObjects);
  });
});

describe("GET /admin/theme-objects e2e", () => {
  it("answers every Theme Object with its composed public URL", async () => {
    liveThemeObjects = [themeObject(CHAT, "chat"), themeObject(LUNE, "lune")];
    const response = await request("GET", "");

    expect(response.status).toBe(200);
    expect(adminThemeObjectListResponseSchema.parse(await response.json())).toEqual([
      { id: CHAT, name: "chat", imageUrl: `${PUBLIC_BUCKET_URL}${CHAT}.webp` },
      { id: LUNE, name: "lune", imageUrl: `${PUBLIC_BUCKET_URL}${LUNE}.webp` },
    ]);
  });

  it("with no Theme Object stored → 200 and an empty list", async () => {
    liveThemeObjects = [];
    const response = await request("GET", "");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });
});

describe("DELETE /admin/theme-objects/:id e2e", () => {
  it("removes the file from storage, then the Theme Object → 204", async () => {
    liveThemeObjects = [themeObject(CHAT, "chat"), themeObject(LUNE, "lune")];
    const response = await request("DELETE", `/${CHAT}`);

    expect(response.status).toBe(204);
    expect(events).toEqual(["remove", "delete"]);
    expect(removals).toEqual([{ bucket: THEME_OBJECTS_BUCKET, paths: [`${CHAT}.webp`] }]);
    expect(liveThemeObjects.map((row) => row.id)).toEqual([LUNE]);
  });

  it.each([
    ["answers an error", async () => ({ error: new Error("storage down") })],
    ["throws", () => Promise.reject(new Error("network down"))],
  ])(
    "when the storage removal %s → 502 and the row stays, a retry succeeds",
    async (_, removal) => {
      answerRemoval = removal;
      const response = await request("DELETE", `/${CHAT}`);

      expect(response.status).toBe(502);
      expect(errorResponseSchema.parse(await response.json()).message).toBe(
        "Impossible de supprimer l’image. Réessayez.",
      );
      expect(liveThemeObjects).toEqual(storedThemeObjects);

      answerRemoval = async () => ({ error: null });
      expect((await request("DELETE", `/${CHAT}`)).status).toBe(204);
      expect(liveThemeObjects).toEqual([]);
    },
  );

  it("a row deletion failing after the storage removal is finished by a retry", async () => {
    failRowDeletion = true;
    expect((await request("DELETE", `/${CHAT}`)).status).toBe(500);
    failRowDeletion = false;

    expect((await request("DELETE", `/${CHAT}`)).status).toBe(204);
    expect(liveThemeObjects).toEqual([]);
  });

  it("an unknown id → 404 « Objet introuvable. », no storage call", async () => {
    const response = await request("DELETE", `/${UNKNOWN_THEME_OBJECT}`);

    expect(response.status).toBe(404);
    expect(errorResponseSchema.parse(await response.json())).toMatchObject({
      code: "NOT_FOUND",
      message: "Objet introuvable.",
    });
    expect(removals).toEqual([]);
  });

  it("a non-UUID id → 400 VALIDATION_FAILED", async () => {
    const response = await request("DELETE", "/not-a-uuid");

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("VALIDATION_FAILED");
  });
});

describe.each([
  ["GET", ""],
  ["DELETE", `/${CHAT}`],
] as const)("%s /admin/theme-objects%s auth", (method, path) => {
  it("without a token → 401, with a player token → 403, nothing touched", async () => {
    expect((await request(method, path, null)).status).toBe(401);
    expect((await request(method, path, playerToken)).status).toBe(403);
    expect(events).toEqual([]);
  });
});
