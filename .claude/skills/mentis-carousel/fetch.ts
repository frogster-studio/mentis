// Reads the public catalog only, so a carousel never shows a Question the app does not serve.
const API_URL = process.env.MENTIS_API_URL ?? "https://mentis-production-5adc.up.railway.app";

type Theme = {
  id: string;
  name: string;
  imageUrl: string;
  wideImageUrl: string | null;
  questionCount: number;
  category: { name: string; color: string; secondaryColor: string };
};

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`);
  if (!response.ok) throw new Error(`GET ${path} answered ${response.status}`);
  return (await response.json()) as T;
}

const query = process.argv.slice(2).join(" ").trim();
const themes = await getJson<Theme[]>("/app/themes");

if (query === "") {
  for (const theme of themes) {
    const missing = theme.wideImageUrl === null ? " — sans image secondaire" : "";
    console.log(`${theme.name} (${theme.category.name})${missing}`);
  }
  process.exit(0);
}

const matches = themes.filter((theme) => fold(theme.name).includes(fold(query)));
if (matches.length !== 1) {
  console.error(
    matches.length === 0
      ? `No published Theme matches "${query}". Published: ${themes.map((t) => t.name).join(", ")}`
      : `"${query}" matches several Themes: ${matches.map((t) => t.name).join(", ")}`,
  );
  process.exit(1);
}

const [theme] = matches;
// The cover is drawn from the Wide Image, and no default stands in for a missing one.
if (theme.wideImageUrl === null) {
  console.error("Ajoute l'image secondaire du thème dans l'admin");
  process.exit(1);
}
const questions = await getJson<unknown[]>(`/app/questions?theme=${theme.id}&n=50`);
console.log(JSON.stringify({ theme, questions }, null, 2));
