import { errorResponseSchema } from "@mentis/contracts/shared";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { getDataSourceToken } from "@nestjs/typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ENV } from "../../_config/env.config";
import { stubDataSource, testEnv } from "../../_tests/test-env";
import { AppModule } from "../../app.module";
import { CatalogRepository, type DrawnQuestion } from "../repositories/catalog.repository";
import { THEME_IMAGES_BUCKET } from "../utils/theme-image-url";

const television = {
  id: "television",
  name: "Télévision",
  color: "#8e24aa",
  secondaryColor: "#f3e5f5",
  icon: "tv",
};
const histoire = {
  id: "histoire",
  name: "Histoire",
  color: "#6d4c41",
  secondaryColor: "#efebe9",
  icon: "history-edu",
};

const storedThemes = [
  {
    id: "les-simpson",
    slug: "simpson-springfield",
    name: "Les Simpson",
    image: "les-simpson.webp",
    wideImage: "les-simpson/upload-1/les-simpson-wide.webp",
    category: television,
    published: true,
  },
  {
    id: "marie-antoinette",
    slug: "reine-marie-antoinette",
    name: "Marie-Antoinette",
    image: "marie-antoinette.webp",
    wideImage: null,
    category: histoire,
    published: true,
  },
  {
    id: "brouillon",
    slug: "brouillon",
    name: "Brouillon",
    image: "brouillon.webp",
    wideImage: null,
    category: histoire,
    published: false,
  },
];

const question = (
  id: string,
  themeId: string,
  themeName: string,
  explanation: string | null = null,
): DrawnQuestion => ({
  id,
  themeId,
  themeName,
  text: `${id} ?`,
  answer: "42",
  aliases: [],
  misspellings: [],
  wrongChoices: ["1", "2", "3"],
  explanation,
});

const ready = (row: DrawnQuestion) => ({ ...row, readyToBePublished: true });
const unready = (row: DrawnQuestion) => ({ ...row, readyToBePublished: false });

const storedQuestions = [
  ready(question("q1", "les-simpson", "Les Simpson", "Springfield n'est dans **aucun** État.")),
  ready(question("q2", "les-simpson", "Les Simpson")),
  ready(question("q3", "marie-antoinette", "Marie-Antoinette")),
  unready(question("q4", "les-simpson", "Les Simpson")),
  ready(question("q5", "brouillon", "Brouillon")),
];

const themeIsPublished = (themeId: string) =>
  storedThemes.some((theme) => theme.id === themeId && theme.published);

const asServed = ({ readyToBePublished: _, ...row }: (typeof storedQuestions)[number]) => row;

type Draw = { themeId: string | null; count: number };

let draws: Draw[] = [];

// Stands in for Postgres at the repository seam: the SQL itself is proven by the live smoke.
const fakeCatalogRepository = {
  async themesWithQuestionCounts() {
    return storedThemes
      .filter((theme) => theme.published)
      .map(({ published: _, ...theme }) => ({
        ...theme,
        questionCount: storedQuestions.filter(
          (row) => row.themeId === theme.id && row.readyToBePublished,
        ).length,
      }));
  },
  async publishedThemeExists(id) {
    return themeIsPublished(id);
  },
  async drawRandomQuestions(themeId, count) {
    draws.push({ themeId, count });
    return storedQuestions
      .filter((row) => row.readyToBePublished && themeIsPublished(row.themeId))
      .filter((row) => themeId === null || row.themeId === themeId)
      .slice(0, count)
      .map(asServed);
  },
  async questionsByIds(ids) {
    return storedQuestions.filter((row) => ids.includes(row.id)).map(asServed);
  },
} satisfies Pick<
  CatalogRepository,
  "themesWithQuestionCounts" | "publishedThemeExists" | "drawRandomQuestions" | "questionsByIds"
>;

describe("app content routes e2e", () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(testEnv)
      .overrideProvider(getDataSourceToken())
      .useValue(stubDataSource)
      .overrideProvider(CatalogRepository)
      .useValue(fakeCatalogRepository)
      .compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    draws = [];
  });

  it("GET /app/themes returns camelCase Published Themes with their slug, Ready Question count and Wide Image URL, null when absent", async () => {
    const response = await fetch(`${baseUrl}/app/themes`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([
      {
        id: "les-simpson",
        slug: "simpson-springfield",
        name: "Les Simpson",
        imageUrl: `${testEnv.SUPABASE_URL}/storage/v1/object/public/${THEME_IMAGES_BUCKET}/les-simpson.webp`,
        wideImageUrl: `${testEnv.SUPABASE_URL}/storage/v1/object/public/${THEME_IMAGES_BUCKET}/les-simpson/upload-1/les-simpson-wide.webp`,
        questionCount: 2,
        category: television,
      },
      {
        id: "marie-antoinette",
        slug: "reine-marie-antoinette",
        name: "Marie-Antoinette",
        imageUrl: `${testEnv.SUPABASE_URL}/storage/v1/object/public/${THEME_IMAGES_BUCKET}/marie-antoinette.webp`,
        wideImageUrl: null,
        questionCount: 1,
        category: histoire,
      },
    ]);
  });

  it("GET /app/questions draws 10 Ready Questions across every Published Theme by default", async () => {
    const response = await fetch(`${baseUrl}/app/questions`);
    expect(response.status).toBe(200);
    expect(draws).toEqual([{ themeId: null, count: 10 }]);
    const body = await response.json();
    expect(body).toHaveLength(3);
    expect(body[0]).toMatchObject({ id: "q1", themeId: "les-simpson", themeName: "Les Simpson" });
    expect(new Set(body.map((row: { themeId: string }) => row.themeId))).toEqual(
      new Set(["les-simpson", "marie-antoinette"]),
    );
  });

  it("GET /app/questions?theme= draws from that Theme only", async () => {
    const response = await fetch(`${baseUrl}/app/questions?theme=les-simpson&n=2`);
    expect(response.status).toBe(200);
    expect(draws).toEqual([{ themeId: "les-simpson", count: 2 }]);
    const body = await response.json();
    expect(body.map((row: { id: string }) => row.id)).toEqual(["q1", "q2"]);
  });

  it("GET /app/questions serves each Question's Explanation as stored, null when it has none", async () => {
    const response = await fetch(`${baseUrl}/app/questions?theme=les-simpson&n=2`);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.map((row: { explanation: string | null }) => row.explanation)).toEqual([
      "Springfield n'est dans **aucun** État.",
      null,
    ]);
  });

  it("GET /app/questions with an unknown theme → 404 THEME_NOT_FOUND, before drawing", async () => {
    const response = await fetch(`${baseUrl}/app/questions?theme=nope`);
    expect(response.status).toBe(404);
    const body = errorResponseSchema.parse(await response.json());
    expect(body.code).toBe("THEME_NOT_FOUND");
    expect(draws).toEqual([]);
  });

  it("GET /app/questions?theme= an unpublished Theme → 404, like any Theme that never existed", async () => {
    const response = await fetch(`${baseUrl}/app/questions?theme=brouillon`);
    expect(response.status).toBe(404);
    expect(errorResponseSchema.parse(await response.json()).code).toBe("THEME_NOT_FOUND");
    expect(draws).toEqual([]);
  });

  it.each(["0", "51", "1.5", "many"])(
    "GET /app/questions?n=%s → 400 VALIDATION_FAILED",
    async (n) => {
      const response = await fetch(`${baseUrl}/app/questions?n=${n}`);
      expect(response.status).toBe(400);
      const body = errorResponseSchema.parse(await response.json());
      expect(body.code).toBe("VALIDATION_FAILED");
      expect(draws).toEqual([]);
    },
  );

  it.each(["/app/themes", "/app/questions?theme=les-simpson"])(
    "GET %s answers identically signed-in and signed-out",
    async (path) => {
      const anonymous = await fetch(`${baseUrl}${path}`);
      const bearing = await fetch(`${baseUrl}${path}`, {
        headers: { Authorization: "Bearer not-a-real-token" },
      });
      expect(bearing.status).toBe(anonymous.status);
      expect(await bearing.json()).toEqual(await anonymous.json());
    },
  );
});
