import { randomUUID } from "node:crypto";
import { errorResponseSchema } from "@mentis/contracts/shared";
import { BadRequestException, ConflictException, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { getDataSourceToken } from "@nestjs/typeorm";
import { createLocalJWKSet, exportJWK, generateKeyPair, type JWTPayload, SignJWT } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ENV } from "../../_config/env.config";
import { SUPABASE } from "../../_config/supabase.config";
import { AnecdoteEntity } from "../../_database/entities/anecdote.entity";
import { CategoryEntity } from "../../_database/entities/category.entity";
import { QuestionEntity } from "../../_database/entities/question.entity";
import { ThemeEntity } from "../../_database/entities/theme.entity";
import { ThemeObjectEntity } from "../../_database/entities/theme-object.entity";
import { stubDataSource, testEnv } from "../../_tests/test-env";
import { AppModule } from "../../app.module";
import { JWKS } from "../../auth/jwks";
import { THEME_IMAGES_BUCKET } from "../../catalog/utils/theme-image-url";
import { CurationRepository } from "../repositories/curation.repository";
import { slugify } from "../utils/slugify";

const PLAYER_ID = "11111111-1111-4111-8111-111111111111";
const TELEVISION = "3f1d0d3a-0000-4000-8000-000000000001";
const HISTOIRE = "3f1d0d3a-0000-4000-8000-000000000002";
const MUSIQUE = "3f1d0d3a-0000-4000-8000-000000000003";
const AUTHORED_CATEGORY = "3f1d0d3a-0000-4000-8000-000000000004";
const UNKNOWN_CATEGORY = "3f1d0d3a-0000-4000-8000-00000000ffff";
const SIMPSON = "5c2e0d3a-0000-4000-8000-000000000001";
const BROUILLON = "5c2e0d3a-0000-4000-8000-000000000002";
const AUTHORED_THEME = "5c2e0d3a-0000-4000-8000-000000000003";
const UNKNOWN_THEME = "5c2e0d3a-0000-4000-8000-00000000ffff";
const DONUT = "6d5e0d3a-0000-4000-8000-000000000001";
const SKATEBOARD = "6d5e0d3a-0000-4000-8000-000000000002";
const DELETED_THEME_OBJECT = "6d5e0d3a-0000-4000-8000-00000000ffff";
const CAPITALE = "9a3e0d3a-0000-4000-8000-000000000001";
const DRAPEAU = "9a3e0d3a-0000-4000-8000-000000000002";
const MONNAIE = "9a3e0d3a-0000-4000-8000-000000000003";
const BROUILLON_QUESTION = "9a3e0d3a-0000-4000-8000-000000000004";
const AUTHORED = "9a3e0d3a-0000-4000-8000-000000000005";
const UNKNOWN_QUESTION = "9a3e0d3a-0000-4000-8000-00000000ffff";
const AUTHORED_ANECDOTE = "7b4e0d3a-0000-4000-8000-000000000001";
const BARE_ANECDOTE = "7b4e0d3a-0000-4000-8000-000000000002";
const ILLUSTRATED_ANECDOTE = "7b4e0d3a-0000-4000-8000-000000000003";
const UNKNOWN_ANECDOTE = "7b4e0d3a-0000-4000-8000-00000000ffff";
const ILLUSTRATED_ANECDOTE_IMAGE = `${ILLUSTRATED_ANECDOTE}/0d9f0d3a-0000-4000-8000-000000000001.webp`;

type Aged = { id: string; createdAt: Date };

const newestFirst = <Row extends Aged>(rows: Row[]): Row[] =>
  [...rows].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id),
  );

const category = (
  id: string,
  name: string,
  color: string,
  secondaryColor: string,
  icon: string,
  createdAt: string,
): CategoryEntity =>
  Object.assign(new CategoryEntity(), {
    id,
    slug: slugify(name),
    name,
    color,
    secondaryColor,
    icon,
    createdAt: new Date(createdAt),
  });

const storedCategories = [
  category(TELEVISION, "Télévision", "#8e24aa", "#f3e5f5", "tv", "2026-08-01T10:00:00.000Z"),
  category(HISTOIRE, "Histoire", "#6d4c41", "#efebe9", "history-edu", "2026-08-20T10:00:00.000Z"),
  category(MUSIQUE, "Musique", "#1e88e5", "#e3f2fd", "music-note", "2026-08-10T10:00:00.000Z"),
];

const themeObject = (id: string, name: string): ThemeObjectEntity =>
  Object.assign(new ThemeObjectEntity(), { id, name, image: `${id}.webp` });

const storedThemeObjects = [themeObject(DONUT, "donut"), themeObject(SKATEBOARD, "skateboard")];

const stillStored = (themeObjects: { id?: string }[]): ThemeObjectEntity[] =>
  storedThemeObjects.filter((row) => themeObjects.some(({ id }) => id === row.id));

const theme = (
  id: string,
  name: string,
  categoryId: string,
  published: boolean,
  createdAt: string,
): ThemeEntity =>
  Object.assign(new ThemeEntity(), {
    id,
    slug: slugify(name),
    name,
    categoryId,
    image: `${id}.webp`,
    wideImage: null,
    published,
    themeObjects: [],
    createdAt: new Date(createdAt),
  });

const storedThemes = [
  theme(SIMPSON, "Les Simpson", TELEVISION, true, "2026-08-05T10:00:00.000Z"),
  theme(BROUILLON, "Brouillon", HISTOIRE, false, "2026-08-22T10:00:00.000Z"),
];

const question = (
  id: string,
  themeId: string,
  readyToBePublished: boolean,
  createdAt: string,
): QuestionEntity =>
  Object.assign(new QuestionEntity(), {
    id,
    themeId,
    text: `${id} ?`,
    answer: "42",
    aliases: [],
    misspellings: [],
    wrongChoices: ["1", "2", "3"],
    explanation: null,
    readyToBePublished,
    createdAt: new Date(createdAt),
  });

const STORED_EXPLANATION = "Canberra fut choisie pour départager Sydney et Melbourne.";

const storedQuestions = [
  Object.assign(question(CAPITALE, SIMPSON, true, "2026-08-06T10:00:00.000Z"), {
    explanation: STORED_EXPLANATION,
  }),
  question(DRAPEAU, SIMPSON, true, "2026-08-09T10:00:00.000Z"),
  question(MONNAIE, SIMPSON, false, "2026-08-07T10:00:00.000Z"),
  question(BROUILLON_QUESTION, BROUILLON, false, "2026-08-23T10:00:00.000Z"),
];

let liveCategories: CategoryEntity[] = [];
let liveThemes: ThemeEntity[] = [];
let liveQuestions: QuestionEntity[] = [];
let liveAnecdotes: AnecdoteEntity[] = [];

// Stands in for Postgres at the repository seam: the SQL itself is proven by the live smoke.
const fakeCurationRepository = {
  async listCategories() {
    return newestFirst(liveCategories);
  },
  async createCategory(authored) {
    if (liveCategories.some((row) => row.slug === authored.slug)) {
      throw new ConflictException({ message: `A Category is already named ${authored.name}` });
    }
    const created = Object.assign(new CategoryEntity(), authored, {
      id: AUTHORED_CATEGORY,
      createdAt: new Date("2026-08-24T10:00:00.000Z"),
    });
    liveCategories.push(created);
    return created;
  },
  async updateCategory(authored) {
    const stored = liveCategories.find((row) => row.id === authored.id);
    if (stored === undefined) {
      return null;
    }
    const updated = Object.assign(new CategoryEntity(), stored, authored);
    liveCategories = liveCategories.map((row) => (row.id === updated.id ? updated : row));
    return updated;
  },
  async deleteCategory(id) {
    if (liveThemes.some((row) => row.categoryId === id)) {
      throw new ConflictException({ message: `Category ${id} still holds Themes` });
    }
    const remaining = liveCategories.filter((row) => row.id !== id);
    const wasDeleted = remaining.length < liveCategories.length;
    liveCategories = remaining;
    return wasDeleted;
  },
  async listThemes() {
    return newestFirst(liveThemes).map((entity) => ({
      entity,
      questionCount: liveQuestions.filter((row) => row.themeId === entity.id).length,
      readyQuestionCount: liveQuestions.filter(
        (row) => row.themeId === entity.id && row.readyToBePublished,
      ).length,
    }));
  },
  async findTheme(id) {
    return liveThemes.find((row) => row.id === id) ?? null;
  },
  async isImageReferenced(path) {
    return liveThemes.some((row) => row.image === path || row.wideImage === path);
  },
  async createTheme(authored) {
    if (liveThemes.some((row) => row.slug === authored.slug)) {
      throw new ConflictException({ message: `A Theme is already named ${authored.name}` });
    }
    if (!liveCategories.some((row) => row.id === authored.categoryId)) {
      throw new BadRequestException({
        message: "This Theme names a Category that no longer exists",
      });
    }
    const created = Object.assign(new ThemeEntity(), authored, {
      id: authored.id ?? AUTHORED_THEME,
      themeObjects: stillStored(authored.themeObjects ?? []),
      createdAt: new Date("2026-08-24T10:00:00.000Z"),
    });
    liveThemes.push(created);
    return created;
  },
  async updateTheme(authored, expected) {
    const stored = liveThemes.find((row) => row.id === authored.id);
    if (stored === undefined) {
      return null;
    }
    if (expected && stored.image !== expected.image) throw new ConflictException("Image changed");
    if (authored.categoryId && !liveCategories.some((row) => row.id === authored.categoryId))
      throw new BadRequestException("This Theme names a Category that no longer exists");
    const updated = Object.assign(new ThemeEntity(), stored, authored, {
      themeObjects:
        authored.themeObjects === undefined
          ? stored.themeObjects
          : stillStored(authored.themeObjects),
    });
    liveThemes = liveThemes.map((row) => (row.id === updated.id ? updated : row));
    return updated;
  },
  async stageTheme(staging) {
    const stored = liveThemes.find((row) => row.id === staging.id);
    if (stored === undefined) {
      return null;
    }
    const staged = Object.assign(new ThemeEntity(), stored, staging);
    liveThemes = liveThemes.map((row) => (row.id === staged.id ? staged : row));
    return staged;
  },
  // Postgres cascades the Theme's Questions; the fake owes the columns the same truth.
  async deleteTheme(id) {
    const remaining = liveThemes.filter((row) => row.id !== id);
    const wasDeleted = remaining.length < liveThemes.length;
    liveThemes = remaining;
    liveQuestions = liveQuestions.filter((row) => row.themeId !== id);
    return wasDeleted;
  },
  async listQuestions(themeId) {
    return newestFirst(
      liveQuestions.filter((row) => themeId === undefined || row.themeId === themeId),
    );
  },
  async createQuestion(authored) {
    const created = Object.assign(new QuestionEntity(), authored, {
      id: AUTHORED,
      createdAt: new Date("2026-08-24T10:00:00.000Z"),
    });
    liveQuestions.push(created);
    return created;
  },
  async updateQuestion(authored) {
    const stored = liveQuestions.find((row) => row.id === authored.id);
    if (stored === undefined) {
      return null;
    }
    const updated = Object.assign(new QuestionEntity(), stored, authored);
    liveQuestions = liveQuestions.map((row) => (row.id === updated.id ? updated : row));
    return updated;
  },
  async deleteQuestion(id) {
    const remaining = liveQuestions.filter((row) => row.id !== id);
    const wasDeleted = remaining.length < liveQuestions.length;
    liveQuestions = remaining;
    return wasDeleted;
  },
  async listAnecdotes() {
    return newestFirst(liveAnecdotes);
  },
  async createAnecdote(authored) {
    return Object.assign(new AnecdoteEntity(), authored, {
      id: AUTHORED_ANECDOTE,
      createdAt: new Date("2026-08-24T10:00:00.000Z"),
      updatedAt: new Date("2026-08-24T10:00:00.000Z"),
    });
  },
  async updateAnecdote(authored) {
    const stored = liveAnecdotes.find((row) => row.id === authored.id);
    if (stored === undefined) {
      return null;
    }
    const updated = Object.assign(new AnecdoteEntity(), stored, authored);
    liveAnecdotes = liveAnecdotes.map((row) => (row.id === updated.id ? updated : row));
    return updated;
  },
} satisfies Pick<
  CurationRepository,
  | "listCategories"
  | "createCategory"
  | "updateCategory"
  | "deleteCategory"
  | "listThemes"
  | "findTheme"
  | "isImageReferenced"
  | "createTheme"
  | "updateTheme"
  | "stageTheme"
  | "deleteTheme"
  | "listQuestions"
  | "createQuestion"
  | "updateQuestion"
  | "deleteQuestion"
  | "listAnecdotes"
  | "createAnecdote"
  | "updateAnecdote"
>;

let signedUploads: { bucket: string; path: string }[] = [];
let removedPaths: string[] = [];
let isStorageRemovalDown = false;

// Stands in for Supabase Storage: the API signs uploads, checks their metadata and deletes replaced images.
const stubSupabase = {
  storage: {
    from: (bucket: string) => ({
      info: async () => ({ data: { contentType: "image/webp", size: 1024 }, error: null }),
      remove: async (paths: string[]) => {
        if (isStorageRemovalDown) return { error: new Error("Storage offline") };
        removedPaths.push(...paths);
        return { error: null };
      },
      createSignedUploadUrl: (path: string) => {
        signedUploads.push({ bucket, path });
        return Promise.resolve({
          data: {
            signedUrl: `${testEnv.SUPABASE_URL}/storage/v1/object/upload/sign/${bucket}/${path}?token=stub`,
          },
          error: null,
        });
      },
    }),
  },
};

const AUTHORED_QUESTION = {
  themeId: SIMPSON,
  text: "Quelle est la capitale de l'Australie ?",
  answer: "Canberra",
  wrongChoices: ["Sydney", "Melbourne", "Perth"],
  explanation: `  ${STORED_EXPLANATION}  `,
  aliases: ["Canbera City"],
  misspellings: ["Camberra"],
};

const AUTHORED_CATEGORY_WRITE = {
  name: "Ciné & Séries",
  color: "#00897b",
  secondaryColor: "#e0f2f1",
  icon: "movie",
};

const AUTHORED_THEME_WRITE = {
  name: "Kaamelott",
  categoryId: TELEVISION,
  image: "default.webp",
};

const SIMPSON_WIDE_IMAGE = `${SIMPSON}/0d9f0d3a-0000-4000-8000-000000000002/les-simpson-wide.webp`;

const SIMPSON_WRITE = {
  name: "Les Simpson",
  categoryId: TELEVISION,
  image: `${SIMPSON}.webp`,
  wideImage: SIMPSON_WIDE_IMAGE,
};

const STORED_ANECDOTE = "Le **Piton de la Fournaise** entre en éruption __presque chaque année__.";

const AUTHORED_ANECDOTE_WRITE = { text: `  ${STORED_ANECDOTE}  ` };

const REWRITTEN_ANECDOTE = "La **tour Eiffel** grandit d’__une quinzaine de centimètres__ l’été.";

const anecdote = (id: string, image: string | null, createdAt: string): AnecdoteEntity =>
  Object.assign(new AnecdoteEntity(), {
    id,
    text: STORED_ANECDOTE,
    image,
    createdAt: new Date(createdAt),
  });

const storedAnecdotes = [
  anecdote(BARE_ANECDOTE, null, "2026-08-24T10:00:00.000Z"),
  anecdote(ILLUSTRATED_ANECDOTE, ILLUSTRATED_ANECDOTE_IMAGE, "2026-08-25T10:00:00.000Z"),
];

const WRITE_ROUTES = [
  { method: "POST", path: "/admin/questions", body: AUTHORED_QUESTION },
  { method: "PATCH", path: `/admin/questions/${CAPITALE}`, body: AUTHORED_QUESTION },
  { method: "DELETE", path: `/admin/questions/${CAPITALE}`, body: undefined },
  { method: "POST", path: "/admin/categories", body: AUTHORED_CATEGORY_WRITE },
  { method: "PATCH", path: `/admin/categories/${MUSIQUE}`, body: AUTHORED_CATEGORY_WRITE },
  { method: "DELETE", path: `/admin/categories/${MUSIQUE}`, body: undefined },
  { method: "POST", path: "/admin/themes", body: AUTHORED_THEME_WRITE },
  { method: "PATCH", path: `/admin/themes/${SIMPSON}`, body: AUTHORED_THEME_WRITE },
  { method: "DELETE", path: `/admin/themes/${BROUILLON}`, body: undefined },
  { method: "PATCH", path: `/admin/themes/${BROUILLON}/staging`, body: { published: true } },
  {
    method: "PATCH",
    path: `/admin/questions/${CAPITALE}/staging`,
    body: { readyToBePublished: false },
  },
  {
    method: "POST",
    path: "/admin/themes/image-upload-url",
    body: { themeId: SIMPSON, name: "Les Simpson", expectedImage: `${SIMPSON}.webp` },
  },
  {
    method: "POST",
    path: `/admin/themes/${SIMPSON}/image/reset`,
    body: { expectedImage: `${SIMPSON}.webp` },
  },
  { method: "POST", path: "/admin/themes/image-cleanup", body: { token: "invalid" } },
  { method: "POST", path: "/admin/anecdotes", body: AUTHORED_ANECDOTE_WRITE },
  {
    method: "PATCH",
    path: `/admin/anecdotes/${ILLUSTRATED_ANECDOTE}`,
    body: { text: ` ${REWRITTEN_ANECDOTE} ` },
  },
  { method: "DELETE", path: `/admin/anecdotes/${ILLUSTRATED_ANECDOTE}`, body: undefined },
];

const LIST_ROUTES = [
  "/admin/themes/image-config",
  "/admin/categories",
  "/admin/themes",
  `/admin/questions?themeId=${SIMPSON}`,
  "/admin/questions",
  "/admin/anecdotes",
];

describe("admin curation routes e2e", () => {
  let app: INestApplication;
  let baseUrl: string;
  let playerToken: string;
  let editorToken: string;
  let mint: (sub: string, appMetadata: JWTPayload) => Promise<string>;

  const asEditor = (path: string) =>
    fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${editorToken}` } });

  const write = (
    route: { method: string; path: string; body?: unknown },
    token?: string,
  ): Promise<Response> =>
    fetch(`${baseUrl}${route.path}`, {
      method: route.method,
      headers: {
        ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }),
        ...(route.body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: route.body === undefined ? undefined : JSON.stringify(route.body),
    });

  beforeEach(async () => {
    // One Editor per test: a shared one would spend the suite's whole rate limit.
    editorToken = await mint(randomUUID(), { provider: "email", role: "editor" });
    liveCategories = [...storedCategories];
    liveThemes = [...storedThemes];
    liveQuestions = [...storedQuestions];
    liveAnecdotes = [...storedAnecdotes];
    signedUploads = [];
    removedPaths = [];
    isStorageRemovalDown = false;
  });

  beforeAll(async () => {
    const signingKey = await generateKeyPair("ES256", { extractable: true });
    const publicJwk = { ...(await exportJWK(signingKey.publicKey)), alg: "ES256", kid: "test-key" };
    mint = (sub, appMetadata) =>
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
    app = moduleRef.createNestApplication();
    await app.listen(0);
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(LIST_ROUTES)("GET %s anonymously → 401 UNAUTHENTICATED", async (path) => {
    const response = await fetch(`${baseUrl}${path}`);
    expect(response.status).toBe(401);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("UNAUTHENTICATED");
  });

  it.each(LIST_ROUTES)("GET %s with a player token → 403 FORBIDDEN", async (path) => {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${playerToken}` },
    });
    expect(response.status).toBe(403);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("FORBIDDEN");
  });

  it.each(LIST_ROUTES)("GET %s with an editor token → 200", async (path) => {
    expect((await asEditor(path)).status).toBe(200);
  });

  it("GET /admin/categories serves every Category, newest first, slug held back", async () => {
    expect(await (await asEditor("/admin/categories")).json()).toEqual([
      {
        id: HISTOIRE,
        name: "Histoire",
        color: "#6d4c41",
        secondaryColor: "#efebe9",
        icon: "history-edu",
      },
      {
        id: MUSIQUE,
        name: "Musique",
        color: "#1e88e5",
        secondaryColor: "#e3f2fd",
        icon: "music-note",
      },
      {
        id: TELEVISION,
        name: "Télévision",
        color: "#8e24aa",
        secondaryColor: "#f3e5f5",
        icon: "tv",
      },
    ]);
  });

  it("GET /admin/categories breaks a createdAt tie on the id, not on storage order", async () => {
    const sameMoment = "2026-08-15T10:00:00.000Z";
    liveCategories = [
      category(HISTOIRE, "Histoire", "#6d4c41", "#efebe9", "history-edu", sameMoment),
      category(MUSIQUE, "Musique", "#1e88e5", "#e3f2fd", "music-note", sameMoment),
      category(TELEVISION, "Télévision", "#8e24aa", "#f3e5f5", "tv", sameMoment),
    ];

    const listed = await (await asEditor("/admin/categories")).json();

    expect(listed.map((row: { id: string }) => row.id)).toEqual([MUSIQUE, HISTOIRE, TELEVISION]);
  });

  it("GET /admin/themes serves unpublished Themes too, with both Question counts", async () => {
    expect(await (await asEditor("/admin/themes")).json()).toEqual([
      {
        id: BROUILLON,
        name: "Brouillon",
        categoryId: HISTOIRE,
        image: `${BROUILLON}.webp`,
        wideImage: null,
        objectIds: [],
        published: false,
        questionCount: 1,
        readyQuestionCount: 0,
      },
      {
        id: SIMPSON,
        name: "Les Simpson",
        categoryId: TELEVISION,
        image: `${SIMPSON}.webp`,
        wideImage: null,
        objectIds: [],
        published: true,
        questionCount: 3,
        readyQuestionCount: 2,
      },
    ]);
  });

  it("GET /admin/questions?themeId= serves that Theme's Questions, staged or not, newest first", async () => {
    const body = await (await asEditor(`/admin/questions?themeId=${SIMPSON}`)).json();
    expect(body.map((row: { id: string }) => row.id)).toEqual([DRAPEAU, MONNAIE, CAPITALE]);
    expect(body[1]).toEqual({
      id: MONNAIE,
      themeId: SIMPSON,
      text: `${MONNAIE} ?`,
      answer: "42",
      aliases: [],
      misspellings: [],
      wrongChoices: ["1", "2", "3"],
      explanation: null,
      readyToBePublished: false,
    });
    expect(body[2]).toMatchObject({ id: CAPITALE, explanation: STORED_EXPLANATION });
  });

  it("GET /admin/questions without a Theme serves every Question across Themes, newest first", async () => {
    const body = await (await asEditor("/admin/questions")).json();
    expect(body.map((row: { id: string }) => row.id)).toEqual([
      BROUILLON_QUESTION,
      DRAPEAU,
      MONNAIE,
      CAPITALE,
    ]);
  });

  it.each(["?themeId=", "?themeId=les-simpson"])(
    "GET /admin/questions%s → 400 VALIDATION_FAILED",
    async (query) => {
      const response = await asEditor(`/admin/questions${query}`);
      expect(response.status).toBe(400);
      expect(errorResponseSchema.parse(await response.json()).code).toBe("VALIDATION_FAILED");
    },
  );

  it.each(WRITE_ROUTES)("$method $path anonymously → 401 UNAUTHENTICATED", async (route) => {
    const response = await write(route);
    expect(response.status).toBe(401);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("UNAUTHENTICATED");
  });

  it.each(WRITE_ROUTES)("$method $path with a player token → 403 FORBIDDEN", async (route) => {
    const response = await write(route, playerToken);
    expect(response.status).toBe(403);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("FORBIDDEN");
  });

  it("POST /admin/questions stores the Question unstaged, its variants lowercased", async () => {
    const response = await write(WRITE_ROUTES[0], editorToken);

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      id: AUTHORED,
      themeId: SIMPSON,
      text: "Quelle est la capitale de l'Australie ?",
      answer: "Canberra",
      wrongChoices: ["Sydney", "Melbourne", "Perth"],
      explanation: STORED_EXPLANATION,
      aliases: ["canbera city"],
      misspellings: ["camberra"],
      readyToBePublished: false,
    });
  });

  it("POST /admin/questions puts the new Question on top of its Theme's column", async () => {
    await write(WRITE_ROUTES[0], editorToken);

    const body = await (await asEditor(`/admin/questions?themeId=${SIMPSON}`)).json();
    expect(body.map((row: { id: string }) => row.id)).toEqual([
      AUTHORED,
      DRAPEAU,
      MONNAIE,
      CAPITALE,
    ]);
  });

  it.each([
    ["no text", { text: "   " }],
    ["no designated correct answer", { answer: "" }],
    ["three answers only", { wrongChoices: ["Sydney", "Melbourne"] }],
    ["a wrong choice repeating the correct one", { wrongChoices: ["Sydney", "canberra", "Perth"] }],
    ["an Explanation of 401 characters", { explanation: "a".repeat(401) }],
  ])("POST /admin/questions with %s → 400 VALIDATION_FAILED", async (_case, incomplete) => {
    const response = await write(
      { method: "POST", path: "/admin/questions", body: { ...AUTHORED_QUESTION, ...incomplete } },
      editorToken,
    );

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("VALIDATION_FAILED");
  });

  it("PATCH /admin/questions/:id rewrites the Question and leaves its staging flag alone", async () => {
    const response = await write(WRITE_ROUTES[1], editorToken);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: CAPITALE,
      themeId: SIMPSON,
      text: "Quelle est la capitale de l'Australie ?",
      answer: "Canberra",
      wrongChoices: ["Sydney", "Melbourne", "Perth"],
      explanation: STORED_EXPLANATION,
      aliases: ["canbera city"],
      misspellings: ["camberra"],
      readyToBePublished: true,
    });
  });

  it("PATCH /admin/questions/:id with a null Explanation clears the stored one", async () => {
    const response = await write(
      {
        method: "PATCH",
        path: `/admin/questions/${CAPITALE}`,
        body: { ...AUTHORED_QUESTION, explanation: null },
      },
      editorToken,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: CAPITALE, explanation: null });
  });

  it("DELETE /admin/questions/:id drops it from its Theme's column", async () => {
    const response = await write(WRITE_ROUTES[2], editorToken);

    expect(response.status).toBe(204);
    const body = await (await asEditor(`/admin/questions?themeId=${SIMPSON}`)).json();
    expect(body.map((row: { id: string }) => row.id)).toEqual([DRAPEAU, MONNAIE]);
  });

  it.each(["PATCH", "DELETE"])(
    "%s /admin/questions on an unknown id → 404 NOT_FOUND",
    async (method) => {
      const response = await write(
        {
          method,
          path: `/admin/questions/${UNKNOWN_QUESTION}`,
          body: method === "PATCH" ? AUTHORED_QUESTION : undefined,
        },
        editorToken,
      );

      expect(response.status).toBe(404);
      expect(errorResponseSchema.parse(await response.json()).code).toBe("NOT_FOUND");
    },
  );

  it.each(["PATCH", "DELETE"])("%s /admin/questions on a malformed id → 400", async (method) => {
    const response = await write(
      {
        method,
        path: "/admin/questions/les-simpson",
        body: method === "PATCH" ? AUTHORED_QUESTION : undefined,
      },
      editorToken,
    );

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("VALIDATION_FAILED");
  });
  it("POST /admin/categories tops the column with a Category carrying no slug", async () => {
    const response = await write(WRITE_ROUTES[3], editorToken);

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      id: AUTHORED_CATEGORY,
      name: "Ciné & Séries",
      color: "#00897b",
      secondaryColor: "#e0f2f1",
      icon: "movie",
    });
    const listed = await (await asEditor("/admin/categories")).json();
    expect(listed.map((row: { id: string }) => row.id)[0]).toBe(AUTHORED_CATEGORY);
  });

  it("POST /admin/categories refuses a name the stored slugs already answer to", async () => {
    await write(WRITE_ROUTES[3], editorToken);

    const response = await write(
      {
        method: "POST",
        path: "/admin/categories",
        body: { ...AUTHORED_CATEGORY_WRITE, name: "Cine Series" },
      },
      editorToken,
    );

    expect(response.status).toBe(409);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("CONFLICT");
  });

  it.each([
    ["an uppercase hex", { color: "#00897B" }],
    ["a named color", { color: "teal" }],
    ["a short hex", { color: "#abc" }],
    ["an uppercase secondary hex", { secondaryColor: "#E0F2F1" }],
    ["a named secondary color", { secondaryColor: "mintcream" }],
    ["no secondary color at all", { secondaryColor: undefined }],
    ["a blank name", { name: "   " }],
    ["a blank icon", { icon: "" }],
    ["a name no slug can be built from", { name: "!?…" }],
  ])("POST /admin/categories with %s → 400 VALIDATION_FAILED", async (_case, invalid) => {
    const response = await write(
      {
        method: "POST",
        path: "/admin/categories",
        body: { ...AUTHORED_CATEGORY_WRITE, ...invalid },
      },
      editorToken,
    );

    expect(response.status).toBe(400);
    expect(errorResponseSchema.safeParse(await response.json()).success).toBe(true);
  });

  it.each([
    ["an uppercase secondary hex", { secondaryColor: "#E0F2F1" }],
    ["no secondary color at all", { secondaryColor: undefined }],
  ])("PATCH /admin/categories/:id with %s → 400 VALIDATION_FAILED", async (_case, invalid) => {
    const response = await write(
      {
        method: "PATCH",
        path: `/admin/categories/${MUSIQUE}`,
        body: { ...AUTHORED_CATEGORY_WRITE, ...invalid },
      },
      editorToken,
    );

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("VALIDATION_FAILED");
  });

  it("PATCH /admin/categories/:id rewrites its presentation", async () => {
    const response = await write(WRITE_ROUTES[4], editorToken);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: MUSIQUE,
      name: "Ciné & Séries",
      color: "#00897b",
      secondaryColor: "#e0f2f1",
      icon: "movie",
    });
  });

  it("PATCH /admin/categories/:id leaves the slug the name was born with", async () => {
    await write(
      {
        method: "PATCH",
        path: `/admin/categories/${MUSIQUE}`,
        body: { ...AUTHORED_CATEGORY_WRITE, name: "Cinéma" },
      },
      editorToken,
    );

    const response = await write(
      {
        method: "POST",
        path: "/admin/categories",
        body: { ...AUTHORED_CATEGORY_WRITE, name: "Musique" },
      },
      editorToken,
    );

    expect(response.status).toBe(409);
  });

  it("DELETE /admin/categories/:id drops an empty Category from the column", async () => {
    const response = await write(WRITE_ROUTES[5], editorToken);

    expect(response.status).toBe(204);
    const listed = await (await asEditor("/admin/categories")).json();
    expect(listed.map((row: { id: string }) => row.id)).toEqual([HISTOIRE, TELEVISION]);
  });

  it("DELETE /admin/categories/:id on a Category still holding Themes → 409 CONFLICT", async () => {
    const response = await write(
      { method: "DELETE", path: `/admin/categories/${HISTOIRE}`, body: undefined },
      editorToken,
    );

    expect(response.status).toBe(409);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("CONFLICT");
  });

  it.each(["PATCH", "DELETE"])(
    "%s /admin/categories on an unknown id → 404 NOT_FOUND",
    async (method) => {
      const response = await write(
        {
          method,
          path: `/admin/categories/${UNKNOWN_CATEGORY}`,
          body: method === "PATCH" ? AUTHORED_CATEGORY_WRITE : undefined,
        },
        editorToken,
      );

      expect(response.status).toBe(404);
      expect(errorResponseSchema.parse(await response.json()).code).toBe("NOT_FOUND");
    },
  );

  it.each(["PATCH", "DELETE"])("%s /admin/categories on a malformed id → 400", async (method) => {
    const response = await write(
      {
        method,
        path: "/admin/categories/histoire",
        body: method === "PATCH" ? AUTHORED_CATEGORY_WRITE : undefined,
      },
      editorToken,
    );

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("VALIDATION_FAILED");
  });

  it("POST /admin/themes tops the column with an unpublished Theme carrying no slug", async () => {
    const response = await write(WRITE_ROUTES[6], editorToken);

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      id: AUTHORED_THEME,
      name: "Kaamelott",
      categoryId: TELEVISION,
      image: "default.webp",
      wideImage: null,
      objectIds: [],
      published: false,
    });
    const listed = await (await asEditor("/admin/themes")).json();
    expect(listed[0]).toEqual({
      id: AUTHORED_THEME,
      name: "Kaamelott",
      categoryId: TELEVISION,
      image: "default.webp",
      wideImage: null,
      objectIds: [],
      published: false,
      questionCount: 0,
      readyQuestionCount: 0,
    });
  });

  it("POST /admin/themes refuses a name the stored slugs already answer to", async () => {
    const response = await write(
      {
        method: "POST",
        path: "/admin/themes",
        body: { ...AUTHORED_THEME_WRITE, name: "les simpson" },
      },
      editorToken,
    );

    expect(response.status).toBe(409);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("CONFLICT");
  });

  it.each([
    ["a blank name", { name: "   " }],
    ["a blank image path", { image: "  " }],
    ["a Category slug where a uuid belongs", { categoryId: "television" }],
    ["a name no slug can be built from", { name: "!?…" }],
    ["a Category no row answers to", { categoryId: UNKNOWN_CATEGORY }],
  ])("POST /admin/themes with %s → 400", async (_case, invalid) => {
    const response = await write(
      { method: "POST", path: "/admin/themes", body: { ...AUTHORED_THEME_WRITE, ...invalid } },
      editorToken,
    );

    expect(response.status).toBe(400);
  });

  it("PATCH /admin/themes/:id moves it to another Category and leaves Published alone", async () => {
    const response = await write(
      {
        method: "PATCH",
        path: `/admin/themes/${SIMPSON}`,
        body: { ...AUTHORED_THEME_WRITE, categoryId: MUSIQUE },
      },
      editorToken,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: SIMPSON,
      name: "Kaamelott",
      categoryId: MUSIQUE,
      image: "default.webp",
      wideImage: null,
      objectIds: [],
      published: true,
    });
  });

  it("PATCH /admin/themes/:id leaves the slug the name was born with", async () => {
    await write(
      {
        method: "PATCH",
        path: `/admin/themes/${SIMPSON}`,
        body: { ...AUTHORED_THEME_WRITE, name: "Springfield" },
      },
      editorToken,
    );

    const response = await write(
      {
        method: "POST",
        path: "/admin/themes",
        body: { ...AUTHORED_THEME_WRITE, name: "Les Simpson" },
      },
      editorToken,
    );

    expect(response.status).toBe(409);
  });

  it("DELETE /admin/themes/:id takes its Questions with it", async () => {
    const response = await write(WRITE_ROUTES[8], editorToken);

    expect(response.status).toBe(204);
    const listed = await (await asEditor("/admin/themes")).json();
    expect(listed.map((row: { id: string }) => row.id)).toEqual([SIMPSON]);
    expect(await (await asEditor(`/admin/questions?themeId=${BROUILLON}`)).json()).toEqual([]);
  });

  it("DELETE /admin/themes/:id goes through on a Published Theme: the gate is the dashboard's", async () => {
    const response = await write(
      { method: "DELETE", path: `/admin/themes/${SIMPSON}`, body: undefined },
      editorToken,
    );

    expect(response.status).toBe(204);
  });

  it.each(["PATCH", "DELETE"])(
    "%s /admin/themes on an unknown id → 404 NOT_FOUND",
    async (method) => {
      const response = await write(
        {
          method,
          path: `/admin/themes/${UNKNOWN_THEME}`,
          body: method === "PATCH" ? AUTHORED_THEME_WRITE : undefined,
        },
        editorToken,
      );

      expect(response.status).toBe(404);
      expect(errorResponseSchema.parse(await response.json()).code).toBe("NOT_FOUND");
    },
  );

  it.each(["PATCH", "DELETE"])("%s /admin/themes on a malformed id → 400", async (method) => {
    const response = await write(
      {
        method,
        path: "/admin/themes/les-simpson",
        body: method === "PATCH" ? AUTHORED_THEME_WRITE : undefined,
      },
      editorToken,
    );

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("VALIDATION_FAILED");
  });

  it("PATCH /admin/themes/:id/staging publishes a Theme holding no Ready Question at all", async () => {
    const response = await write(WRITE_ROUTES[9], editorToken);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: BROUILLON,
      name: "Brouillon",
      categoryId: HISTOIRE,
      image: `${BROUILLON}.webp`,
      wideImage: null,
      objectIds: [],
      published: true,
    });
  });

  it("PATCH /admin/questions/:id/staging un-readies the Question a Published Theme leans on", async () => {
    const response = await write(WRITE_ROUTES[10], editorToken);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: CAPITALE,
      themeId: SIMPSON,
      text: `${CAPITALE} ?`,
      answer: "42",
      aliases: [],
      misspellings: [],
      wrongChoices: ["1", "2", "3"],
      explanation: STORED_EXPLANATION,
      readyToBePublished: false,
    });
  });

  it("staging recomputes nothing: the Theme stays Published under a shrinking Ready count", async () => {
    await write(WRITE_ROUTES[10], editorToken);

    const listed = await (await asEditor("/admin/themes")).json();
    expect(listed.find((row: { id: string }) => row.id === SIMPSON)).toMatchObject({
      published: true,
      questionCount: 3,
      readyQuestionCount: 1,
    });
  });

  it.each([
    { path: `/admin/themes/${SIMPSON}/staging`, body: { published: "false" } },
    { path: `/admin/themes/${SIMPSON}/staging`, body: {} },
    { path: `/admin/questions/${CAPITALE}/staging`, body: { readyToBePublished: "false" } },
    { path: `/admin/questions/${CAPITALE}/staging`, body: {} },
  ])("PATCH $path with $body → 400 VALIDATION_FAILED", async (route) => {
    const response = await write({ method: "PATCH", ...route }, editorToken);

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("VALIDATION_FAILED");
  });

  it.each([
    { path: `/admin/themes/${UNKNOWN_THEME}/staging`, body: { published: true } },
    { path: `/admin/questions/${UNKNOWN_QUESTION}/staging`, body: { readyToBePublished: true } },
  ])("PATCH $path → 404 NOT_FOUND", async (route) => {
    const response = await write({ method: "PATCH", ...route }, editorToken);

    expect(response.status).toBe(404);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("NOT_FOUND");
  });

  it("POST /admin/themes/image-upload-url signs a fresh webp object of the theme-images bucket", async () => {
    const response = await write(WRITE_ROUTES[11], editorToken);

    expect(response.status).toBe(200);
    const minted = await response.json();
    expect(minted.path).toMatch(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/les-simpson\.webp$/);
    expect(signedUploads).toEqual([{ bucket: THEME_IMAGES_BUCKET, path: minted.path }]);
    expect(minted.signedUrl).toContain(minted.path);
  });

  it("POST /admin/themes/image-upload-url mints a path of its own every time", async () => {
    const first = await (await write(WRITE_ROUTES[11], editorToken)).json();
    const second = await (await write(WRITE_ROUTES[11], editorToken)).json();

    expect(second.path).not.toBe(first.path);
  });

  describe("the associated Theme Objects", () => {
    const patchSimpson = async (associations: { objectIds?: string[] }) => {
      const response = await write(
        {
          method: "PATCH",
          path: `/admin/themes/${SIMPSON}`,
          body: { ...AUTHORED_THEME_WRITE, image: `${SIMPSON}.webp`, ...associations },
        },
        editorToken,
      );
      expect(response.status).toBe(200);
      return (await response.json()).objectIds;
    };

    const listedSimpson = async () => {
      const listed = await (await asEditor("/admin/themes")).json();
      return listed.find((row: { id: string }) => row.id === SIMPSON);
    };

    beforeEach(() => {
      liveThemes = liveThemes.map((row) =>
        row.id === SIMPSON
          ? Object.assign(new ThemeEntity(), row, { themeObjects: storedThemeObjects })
          : row,
      );
    });

    it("GET /admin/themes carries them beside both Question counts", async () => {
      expect(await listedSimpson()).toMatchObject({
        objectIds: [DONUT, SKATEBOARD],
        questionCount: 3,
        readyQuestionCount: 2,
      });
    });

    it("POST /admin/themes stores the ones it names, minus a deleted one", async () => {
      const response = await write(
        {
          method: "POST",
          path: "/admin/themes",
          body: { ...AUTHORED_THEME_WRITE, objectIds: [SKATEBOARD, DELETED_THEME_OBJECT] },
        },
        editorToken,
      );

      expect(response.status).toBe(201);
      expect((await response.json()).objectIds).toEqual([SKATEBOARD]);
    });

    it.each([
      ["the named set", { objectIds: [DONUT] }, [DONUT]],
      ["the named set minus a deleted one", { objectIds: [DONUT, DELETED_THEME_OBJECT] }, [DONUT]],
      ["none from an empty list", { objectIds: [] }, []],
      ["the previous set when objectIds is absent", {}, [DONUT, SKATEBOARD]],
    ])("PATCH /admin/themes/:id stores %s", async (_case, associations, expected) => {
      expect(await patchSimpson(associations)).toEqual(expected);
      expect((await listedSimpson()).objectIds).toEqual(expected);
    });

    it.each([
      { method: "PATCH", path: `/admin/themes/${SIMPSON}/staging`, body: { published: false } },
      {
        method: "POST",
        path: `/admin/themes/${SIMPSON}/image/reset`,
        body: { expectedImage: `${SIMPSON}.webp` },
      },
    ])("$method $path answers with them", async (route) => {
      const response = await write(route, editorToken);

      expect(response.status).toBe(200);
      expect((await response.json()).objectIds).toEqual([DONUT, SKATEBOARD]);
    });
  });

  describe("the Wide Image", () => {
    const signUpload = async (body: Record<string, unknown>) => {
      const response = await write(
        { method: "POST", path: "/admin/themes/image-upload-url", body },
        editorToken,
      );
      expect(response.status).toBe(200);
      return (await response.json()) as { path: string; token: string };
    };

    const signSimpsonWideImage = () =>
      signUpload({
        slot: "wideImage",
        themeId: SIMPSON,
        name: "Les Simpson",
        expectedImage: SIMPSON_WIDE_IMAGE,
      });

    const resetSimpson = (body: Record<string, unknown>) =>
      write({ method: "POST", path: `/admin/themes/${SIMPSON}/image/reset`, body }, editorToken);

    beforeEach(() => {
      liveThemes = liveThemes.map((row) =>
        row.id === SIMPSON
          ? Object.assign(new ThemeEntity(), row, { wideImage: SIMPSON_WIDE_IMAGE })
          : row,
      );
    });

    it("POST /admin/themes with both upload tokens stores both paths in one write", async () => {
      const image = await signUpload({ name: "Kaamelott", expectedImage: "default.webp" });
      const newThemeId = image.path.split("/")[0];
      const wideImage = await signUpload({
        slot: "wideImage",
        newThemeId,
        name: "Kaamelott",
        expectedImage: null,
      });

      const response = await write(
        {
          method: "POST",
          path: "/admin/themes",
          body: {
            ...AUTHORED_THEME_WRITE,
            image: image.path,
            imageUploadToken: image.token,
            wideImage: wideImage.path,
            wideImageUploadToken: wideImage.token,
          },
        },
        editorToken,
      );

      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({
        id: newThemeId,
        image: image.path,
        wideImage: wideImage.path,
      });
      expect(wideImage.path).toMatch(
        new RegExp(`^${newThemeId}/[0-9a-f-]{36}/kaamelott-wide\\.webp$`),
      );
    });

    it("PATCH /admin/themes/:id replacing the Wide Image stores it and deletes the previous one", async () => {
      const upload = await signSimpsonWideImage();

      const response = await write(
        {
          method: "PATCH",
          path: `/admin/themes/${SIMPSON}`,
          body: {
            ...SIMPSON_WRITE,
            expectedWideImage: SIMPSON_WIDE_IMAGE,
            wideImage: upload.path,
            wideImageUploadToken: upload.token,
          },
        },
        editorToken,
      );

      expect(response.status).toBe(200);
      const updated = await response.json();
      expect(updated).toMatchObject({ image: `${SIMPSON}.webp`, wideImage: upload.path });
      expect(updated.cleanupTokens).toBeUndefined();
      expect(removedPaths).toEqual([SIMPSON_WIDE_IMAGE]);
    });

    it("PATCH /admin/themes/:id replacing both images returns a cleanup token per failed deletion", async () => {
      const image = await signUpload({
        themeId: SIMPSON,
        name: "Les Simpson",
        expectedImage: `${SIMPSON}.webp`,
      });
      const wideImage = await signSimpsonWideImage();
      isStorageRemovalDown = true;

      const response = await write(
        {
          method: "PATCH",
          path: `/admin/themes/${SIMPSON}`,
          body: {
            ...SIMPSON_WRITE,
            image: image.path,
            imageUploadToken: image.token,
            wideImage: wideImage.path,
            wideImageUploadToken: wideImage.token,
          },
        },
        editorToken,
      );

      expect(response.status).toBe(200);
      const updated = await response.json();
      expect(updated).toMatchObject({ image: image.path, wideImage: wideImage.path });
      expect(updated.cleanupTokens).toHaveLength(2);
      isStorageRemovalDown = false;
      for (const token of updated.cleanupTokens) {
        const cleaned = await write(
          { method: "POST", path: "/admin/themes/image-cleanup", body: { token } },
          editorToken,
        );
        expect(cleaned.status).toBe(200);
      }
      expect(removedPaths).toEqual([`${SIMPSON}.webp`, SIMPSON_WIDE_IMAGE]);
    });

    it("PATCH /admin/themes/:id with a stale expectedWideImage → 409 CONFLICT", async () => {
      const response = await write(
        {
          method: "PATCH",
          path: `/admin/themes/${SIMPSON}`,
          body: { ...SIMPSON_WRITE, expectedWideImage: null },
        },
        editorToken,
      );

      expect(response.status).toBe(409);
      expect(errorResponseSchema.parse(await response.json()).code).toBe("CONFLICT");
    });

    it("POST /admin/themes/:id/image/reset with slot wideImage leaves no Wide Image", async () => {
      const response = await resetSimpson({
        slot: "wideImage",
        expectedImage: SIMPSON_WIDE_IMAGE,
      });

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ image: `${SIMPSON}.webp`, wideImage: null });
      expect(removedPaths).toEqual([SIMPSON_WIDE_IMAGE]);
    });

    it("POST /admin/themes/:id/image/reset with slot wideImage on a Theme without one → 400", async () => {
      const response = await write(
        {
          method: "POST",
          path: `/admin/themes/${BROUILLON}/image/reset`,
          body: { slot: "wideImage", expectedImage: SIMPSON_WIDE_IMAGE },
        },
        editorToken,
      );

      expect(response.status).toBe(400);
      expect(removedPaths).toEqual([]);
    });

    it("POST /admin/themes/:id/image/reset without slot puts the default image back", async () => {
      const response = await resetSimpson({ expectedImage: `${SIMPSON}.webp` });

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        image: "default.webp",
        wideImage: SIMPSON_WIDE_IMAGE,
      });
      expect(removedPaths).toEqual([`${SIMPSON}.webp`]);
    });
  });

  it("GET /admin/anecdotes serves every Anecdote, newest first, its image as a public URL", async () => {
    expect(await (await asEditor("/admin/anecdotes")).json()).toEqual([
      {
        id: ILLUSTRATED_ANECDOTE,
        text: STORED_ANECDOTE,
        imageUrl: `${testEnv.SUPABASE_URL}/storage/v1/object/public/anecdote-images/${ILLUSTRATED_ANECDOTE_IMAGE}`,
      },
      { id: BARE_ANECDOTE, text: STORED_ANECDOTE, imageUrl: null },
    ]);
  });

  it("POST /admin/anecdotes stores the Anecdote trimmed, its emphasis markers intact", async () => {
    const response = await write(WRITE_ROUTES[14], editorToken);

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      id: AUTHORED_ANECDOTE,
      text: STORED_ANECDOTE,
      image: null,
    });
  });

  it.each([
    ["no text", { text: "   " }],
    ["141 characters", { text: "a".repeat(141) }],
    ["no text key at all", {}],
  ])("POST /admin/anecdotes with %s → 400 VALIDATION_FAILED", async (_case, body) => {
    const response = await write({ method: "POST", path: "/admin/anecdotes", body }, editorToken);

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("VALIDATION_FAILED");
  });

  it("PATCH /admin/anecdotes/:id rewrites the text, trimmed, and leaves the image alone", async () => {
    const response = await write(WRITE_ROUTES[15], editorToken);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: ILLUSTRATED_ANECDOTE,
      text: REWRITTEN_ANECDOTE,
      image: ILLUSTRATED_ANECDOTE_IMAGE,
    });
  });

  it.each([
    ["no text", { text: "   " }],
    ["141 characters, markers counted", { text: `**${"a".repeat(137)}**` }],
    ["no text key at all", {}],
  ])("PATCH /admin/anecdotes/:id with %s → 400 VALIDATION_FAILED", async (_case, body) => {
    const response = await write(
      { method: "PATCH", path: `/admin/anecdotes/${ILLUSTRATED_ANECDOTE}`, body },
      editorToken,
    );

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("VALIDATION_FAILED");
  });

  it("PATCH /admin/anecdotes on an unknown id → 404 NOT_FOUND in French", async () => {
    const response = await write(
      { method: "PATCH", path: `/admin/anecdotes/${UNKNOWN_ANECDOTE}`, body: { text: "Texte" } },
      editorToken,
    );

    expect(response.status).toBe(404);
    expect(errorResponseSchema.parse(await response.json())).toMatchObject({
      code: "NOT_FOUND",
      message: "Anecdote introuvable.",
    });
  });

  it("PATCH /admin/anecdotes on a malformed id → 400", async () => {
    const response = await write(
      { method: "PATCH", path: "/admin/anecdotes/piton", body: { text: "Texte" } },
      editorToken,
    );

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("VALIDATION_FAILED");
  });
});
