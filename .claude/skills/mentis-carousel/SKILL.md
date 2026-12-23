---
name: mentis-carousel
description: >-
  Turn one published Mentis Theme into an 8-slide quiz carousel (3 Questions, question then answer
  per swipe) plus captions for Instagram, LinkedIn and YouTube. Use when Hugo says "carrousel",
  "carousel", "fais un post sur le thème X", or asks for social content from the Catalog.
---

# mentis-carousel

Talk to Hugo in French. Every word on a slide is French.

## 1. Fetch

`bun .claude/skills/mentis-carousel/fetch.ts <theme words>` prints the Theme and all its served Questions as JSON. No argument lists the published Themes, flagging those « sans image secondaire »: the cover needs the Theme's Wide Image, so fetching one without it fails until Hugo adds it in the admin. It reads the public `/app/*` routes, so only what the app serves can reach a post.

## 2. Pick 3 Questions

Score each Question on what makes people swipe and share:

- **Surprise**: the answer contradicts what most people believe (horned helmets → Wagner).
- **Link to today**: an ancient fact landing in daily life (Harald → Bluetooth).
- **Half-known**: a Player hesitates, then remembers. Never trivial, never unreachable.
- **Strong wrong choices**: all three plausible.
- **Short wording**: under 150 characters reads at thumbnail size.

Keep 3 of different kinds. First the one everyone half-remembers: Instagram shows the carousel again from slide 2 to whoever did not swipe, so Question 1 must hook on its own. The most surprising last, since the cover promises it.

## 3. Write the copy

- **Cover**: one anecdote on the Theme, read after the fixed « Tu savais que… » and before « Voici 3 questions pour te tester ». Found on the web, never in the Catalog, and checked against two independent sources. One sentence, 90 characters max, no bold or italic. Concrete and surprising: a name, a number or an everyday thing turned upside down (« Les Vikings appelaient le samedi « le jour du bain ». »). Never a fact one of the 3 Questions reveals.
- **Questions**: text, answer and wrong choices as stored. The Catalog's copy is approved; never rewrite it.
- **Reveal**: 2 sentences, 250 characters max. The stored `explanation` when it exists; otherwise a fact checked against two web sources. Never invent a number or a quote.
- **CTA**: `<questionCount − 3> autres questions sur <Theme> t'attendent`; the line under it is fixed (« Moins de scroll, plus de culture. »).
- **Captions**, one per platform, sharing the same hook:
  - Instagram: hook within 125 characters, 3 to 5 short lines, one ask (« Ton score en commentaire »), up to 5 hashtags.
  - LinkedIn: hook line, a short paragraph on the most surprising fact, one ask, 3 hashtags at most.
  - YouTube post: 2 lines at most, then the ask.
- No em dash, no stock phrase (« plongeons dans », « le saviez-vous », « incroyable »), at most 1 emoji per caption.

Show Hugo the copy slide by slide plus the captions, then wait for his « ok » or a correction. Render nothing before it.

A correction fixes this carousel. Ask whether it should become a rule for every carousel; on his yes, a copy rule goes under Hugo's rules below and a visual one into `render.ts`.

## Hugo's rules

- A caption's score ask is out of 15, like the last slide (« Ton score sur 15 en commentaire »).

## 4. Render

Write the spec to `.carousels/<theme-slug>/spec.json`:

```json
{
  "theme": { "name", "imageUrl", "wideImageUrl", "questionCount", "category": { "name", "color", "secondaryColor" } },
  "cover": { "anecdote", "image"? },
  "questions": [{ "text", "answer", "wrongChoices": ["", "", ""], "reveal" }],
  "cta": { "title" },
  "handle": "@mentis.quiz"
}
```

`theme` is copied as is from the fetch output. Then:

`bun .claude/skills/mentis-carousel/render.ts .carousels/<theme-slug>/spec.json .carousels/<theme-slug>`

This writes `01.png` to `08.png` (1080×1440) and `carousel.pdf` (the LinkedIn document), using the app's fonts, the Wide Image as large as fits on the cover (or `cover.image`, a photo path relative to the spec, uncropped), the Theme Image on Question 1 and the last slide, each answer slide zoomed on the answer alone after its question's full grid, a last slide that asks the score and sends back to the start before the CTA, the Category's secondary colour as the squared paper, its main colour for the Theme chip and the picture border, the `mark.svg` logo in ink (top right on the cover, which drops the handle to sit its content lower), and the icon's yellow-orange gradient on every button. The answer's slot among the choices depends only on the question text, so a re-render keeps the same layout. Read 3 or 4 of the slides back to check nothing overflows. Save the captions to `captions.md` beside them.

## Where it goes

Same files everywhere: Instagram takes the PNGs, LinkedIn the PDF, YouTube the PNGs. YouTube's feed shows posts square, so the slide's core sits in the middle and only the header and footer get cropped. Nothing is posted: Hugo posts.
