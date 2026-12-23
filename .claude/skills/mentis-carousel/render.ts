import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

type Question = {
  text: string;
  answer: string;
  wrongChoices: string[];
  reveal: string;
};

type Spec = {
  theme: {
    name: string;
    imageUrl: string;
    wideImageUrl: string;
    questionCount: number;
    category: { name: string; color: string; secondaryColor: string };
  };
  cover: { anecdote: string; image?: string };
  questions: Question[];
  cta: { title: string };
  handle: string;
};

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const REPO = resolve(import.meta.dir, "../../..");
const FONTS = join(REPO, "apps/mobile/assets/fonts");
const ICON = join(REPO, "apps/mobile/assets/images/icon.png");
const MARK = join(REPO, "apps/mobile/assets/app-icon/mark.svg");
const WIDTH = 1080;
// 3:4 takes the most screen in the Instagram feed.
const HEIGHT = 1440;

const [specPath, outDir] = process.argv.slice(2);
if (!specPath || !outDir) {
  console.error("Usage: bun render.ts <spec.json> <out-dir>");
  process.exit(1);
}

const spec = JSON.parse(readFileSync(specPath, "utf8")) as Spec;
if (spec.questions.length !== 3) throw new Error("A carousel holds exactly 3 Questions");
for (const question of spec.questions) {
  if (question.wrongChoices.length !== 3) throw new Error(`3 wrong choices: ${question.text}`);
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// The answer's slot is fixed by the text, so a re-render never reshuffles an approved deck.
function choices({ text, answer, wrongChoices }: Question): string[] {
  let seed = [...text].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);
  const deck = [answer, ...wrongChoices];
  for (let index = deck.length - 1; index > 0; index--) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    const swap = Math.floor((seed / 2 ** 32) * (index + 1));
    [deck[index], deck[swap]] = [deck[swap], deck[index]];
  }
  return deck;
}

const sizeFor = (text: string, steps: [number, number][], fallback: number) =>
  steps.find(([maxLength]) => text.length <= maxLength)?.[1] ?? fallback;

const dataUri = (bytes: ArrayBuffer | Buffer, mime: string) =>
  `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;

const download = (url: string) =>
  fetch(url).then(async (response) => {
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return dataUri(
      await response.arrayBuffer(),
      response.headers.get("content-type") ?? "image/webp",
    );
  });

const [themeImage, wideImage] = await Promise.all([
  download(spec.theme.imageUrl),
  download(spec.theme.wideImageUrl),
]);
const icon = dataUri(readFileSync(ICON), "image/png");
const mark = dataUri(
  Buffer.from(readFileSync(MARK, "utf8").replace(/fill="url\([^)]*\)"/g, 'fill="#250313"')),
  "image/svg+xml",
);
const accent = spec.theme.category.color;
const paper = spec.theme.category.secondaryColor;

const css = `
@font-face { font-family: Epunda; src: url("file://${FONTS}/EpundaSlab-Regular.ttf"); }
@font-face { font-family: EpundaMedium; src: url("file://${FONTS}/EpundaSlab-Medium.ttf"); }
@font-face { font-family: Inter; src: url("file://${FONTS}/InterTight-Regular.ttf"); }
@font-face { font-family: InterSemi; src: url("file://${FONTS}/InterTight-SemiBold.ttf"); }
@page { size: ${WIDTH}px ${HEIGHT}px; margin: 0; }
* { box-sizing: border-box; margin: 0; }
body { background: ${paper}; }
section {
  width: ${WIDTH}px; height: ${HEIGHT}px; position: relative; overflow: hidden;
  page-break-after: always; color: #250313; font-family: Inter;
  background-color: ${paper};
  background-image:
    linear-gradient(rgba(0,0,0,0.03) 2px, transparent 2px),
    linear-gradient(90deg, rgba(0,0,0,0.03) 2px, transparent 2px);
  background-size: 54px 54px;
  display: flex; flex-direction: column; justify-content: center;
  padding: 150px 96px;
}
.top, .bottom {
  position: absolute; left: 96px; right: 96px; display: flex;
  justify-content: space-between; align-items: center;
}
.top { top: 64px; }
.bottom { bottom: 52px; font-size: 30px; color: rgba(37,3,19,0.6); }
.chip { font-size: 32px; padding: 12px 28px; border-radius: 24px; background: ${accent}; }
.mark { width: 84px; height: 84px; }
.label {
  align-self: flex-start; font-family: InterSemi; font-size: 32px; padding: 10px 24px;
  border-radius: 999px; background: #FFFDFB; border: 2px solid rgba(37,3,19,0.1);
  margin-bottom: 36px;
}
.title { font-family: Epunda; letter-spacing: -2px; line-height: 1.12; }
.muted { color: rgba(37,3,19,0.6); }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 56px; }
.choice {
  min-height: 150px; display: flex; align-items: center; justify-content: center;
  text-align: center; padding: 20px 24px; border-radius: 30px; background: #FFFDFB;
  border: 2px solid rgba(37,3,19,0.1); box-shadow: 0 8px 0 #D7BBA1;
  font-family: InterSemi; line-height: 1.2;
}
.choice.right { background: #22C55E; color: #FFFFFF; box-shadow: 0 8px 0 #023301; border-color: transparent; }
.choice.wrong { opacity: 0.35; box-shadow: none; }
.hint { margin-top: 56px; font-size: 32px; text-align: center; }
.hint b { font-family: InterSemi; }
.card {
  background: #FFFDFB; border: 2px solid rgba(37,3,19,0.1); border-radius: 40px;
  padding: 44px 48px; margin-top: 44px; line-height: 1.4;
}
.pill {
  align-self: center; margin-top: 64px; font-family: InterSemi; font-size: 38px;
  width: 620px; padding: 34px 0; text-align: center; border-radius: 999px;
  background: linear-gradient(180deg, #FFB15E, #FFE798);
  border: 3px solid #250313; box-shadow: 0 10px 0 #250313;
}
`;

const frame = (body: string) => `
<section>
  <div class="top"><span class="chip">${escapeHtml(spec.theme.name)}</span></div>
  ${body}
  <div class="bottom"><span>${escapeHtml(spec.handle)}</span><img class="mark" src="${mark}"></div>
</section>`;

// An anecdote's own picture keeps its proportions, so a portrait is never cropped to 16:9.
const coverImage = spec.cover.image
  ? `<img src="${dataUri(readFileSync(resolve(dirname(specPath), spec.cover.image)), "image/jpeg")}" style="height:560px;align-self:center;border-radius:40px;box-shadow:0 0 0 6px ${accent};">`
  : `<img src="${wideImage}" style="width:960px;height:540px;align-self:center;border-radius:40px;box-shadow:0 0 0 6px ${accent};">`;

// The cover carries the logo up top instead of the handle, which frees room to sit the content lower.
const coverFrame = (body: string) => `
<section style="padding:180px 96px 90px;">
  <div class="top"><span class="chip">${escapeHtml(spec.theme.name)}</span><img class="mark" src="${mark}"></div>
  ${body}
</section>`;

// The ring sits outside the 960 × 540 frame, so the 16:9 Wide Image fills it uncropped.
const cover = coverFrame(`
  ${coverImage}
  <p class="title muted" style="font-size:44px;margin-top:44px;text-align:center;letter-spacing:-1px;">Tu savais que…</p>
  <h1 class="title" style="font-size:${sizeFor(
    spec.cover.anecdote,
    [
      [60, 84],
      [80, 74],
    ],
    66,
  )}px;margin-top:20px;text-align:center;">${escapeHtml(spec.cover.anecdote)}</h1>
  <p class="title muted" style="font-size:44px;margin-top:28px;text-align:center;letter-spacing:-1px;">Voici 3 questions pour te tester</p>
  <span class="pill">Glisse pour jouer →</span>`);

const choiceSize = (deck: string[]) => (deck.some((choice) => choice.length > 20) ? 32 : 40);

const questionSlide = (question: Question, number: number) => {
  const deck = choices(question);
  return frame(
    `
  ${number === 1 ? `<img src="${themeImage}" style="width:888px;height:260px;object-fit:cover;object-position:center 30%;border-radius:32px;box-shadow:0 0 0 6px ${accent};margin-bottom:40px;">` : ""}
  <span class="label">Question ${number}/3</span>
  <h2 class="title" style="font-size:${sizeFor(
    question.text,
    [
      [70, 72],
      [110, 62],
      [150, 54],
    ],
    48,
  )}px;">${escapeHtml(question.text)}</h2>
  <div class="grid" style="${number === 1 ? "margin-top:40px;" : ""}">${deck.map((choice) => `<div class="choice" style="font-size:${choiceSize(deck)}px;${number === 1 ? "min-height:130px;" : ""}">${escapeHtml(choice)}</div>`).join("")}</div>
  <p class="hint muted">De tête : <b>5 pts</b> · Avec les choix : <b>2 pts</b></p>`,
  );
};

// The answer slide zooms on the answer alone, a close-up after the question's wide shot.
const answerSlide = (question: Question, number: number) =>
  frame(
    `
  <span class="label">Réponse ${number}/3</span>
  <div class="choice right" style="min-height:220px;font-size:${question.answer.length > 18 ? 64 : 84}px;font-family:Epunda;letter-spacing:-2px;">${escapeHtml(question.answer)}</div>
  <div class="card" style="margin-top:56px;font-size:${sizeFor(
    question.reveal,
    [
      [160, 46],
      [260, 42],
    ],
    36,
  )}px">${escapeHtml(question.reveal)}</div>`,
  );

// The last slide carries the score ask and sends the reader back to slide 1.
const cta = frame(
  `
  <h2 class="title" style="font-size:80px;text-align:center;">Ton score sur 15 ?</h2>
  <p class="hint muted" style="margin-top:20px;">Dis-le en commentaire, puis fais jouer<br>quelqu’un <b>depuis le début ←</b></p>
  <div style="position:relative;width:220px;height:220px;align-self:center;margin-top:150px;">
    <img src="${themeImage}" style="position:absolute;left:110px;top:-100px;width:174px;height:238px;object-fit:cover;border-radius:22px;border:6px solid ${accent};box-shadow:0 10px 24px rgba(37,3,19,0.25);transform:rotate(8deg);">
    <img src="${icon}" style="position:relative;width:220px;height:220px;border-radius:52px;box-shadow:0 12px 0 #E09250;">
  </div>
  <h2 class="title" style="font-size:${sizeFor(
    spec.cta.title,
    [
      [40, 72],
      [70, 62],
    ],
    54,
  )}px;margin-top:56px;text-align:center;">${escapeHtml(spec.cta.title)}</h2>
  <p class="muted" style="font-size:36px;margin-top:24px;text-align:center;line-height:1.35;">Moins de scroll, plus de culture.</p>
  <span class="pill" style="margin-top:48px;">Gratuit sur iOS et Android</span>`,
);

const slides = [
  cover,
  ...spec.questions.flatMap((question, index) => [
    questionSlide(question, index + 1),
    answerSlide(question, index + 1),
  ]),
  cta,
];

const page = (body: string) =>
  `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`;

const chrome = (args: string[]) => {
  const profile = mkdtempSync(join(tmpdir(), "mentis-carousel-"));
  const run = spawnSync(CHROME, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--allow-file-access-from-files",
    `--user-data-dir=${profile}`,
    "--virtual-time-budget=3000",
    ...args,
  ]);
  rmSync(profile, { recursive: true, force: true });
  if (run.status !== 0) throw new Error(`Chrome failed: ${run.stderr.toString()}`);
};

const out = resolve(outDir);
mkdirSync(out, { recursive: true });
const work = mkdtempSync(join(tmpdir(), "mentis-carousel-html-"));

slides.forEach((slide, index) => {
  const html = join(work, `slide-${index + 1}.html`);
  writeFileSync(html, page(slide));
  const png = join(out, `${String(index + 1).padStart(2, "0")}.png`);
  chrome([`--window-size=${WIDTH},${HEIGHT}`, `--screenshot=${png}`, `file://${html}`]);
});

const deckHtml = join(work, "deck.html");
writeFileSync(deckHtml, page(slides.join("")));
chrome([
  "--no-pdf-header-footer",
  `--print-to-pdf=${join(out, "carousel.pdf")}`,
  `file://${deckHtml}`,
]);
rmSync(work, { recursive: true, force: true });

console.log(`${slides.length} slides + carousel.pdf in ${dirname(join(out, "x"))}`);
