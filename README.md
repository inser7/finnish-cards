# Finnish flashcards

[🇷🇺 Русская версия](README.ru.md)

Finnish–Russian vocabulary flashcards. The site is a Vite app published on GitHub Pages, and it can be installed on an iPhone home screen.

**https://inser7.github.io/finnish-cards/**

## Local development

Node.js 22.

```bash
npm i
npm run dev
```

The dev server uses the `/finnish-cards/` base path, the same as GitHub Pages.

```bash
npm run build
npm run preview
```

## Adding words

Words live in plain text files under `words/`: one topic per file (`words/greet.txt`, `words/food.txt`, and so on). The build reads them during `npm run dev` and `npm run build`. Add a line and push to `main`, and Pages redeploys.

Each line is `Finnish | Russian | pronunciation`. Pronunciation is optional. Blank lines and lines starting with `#` are ignored. `|` separates the fields, so don't use it inside a word.

Example, `words/food.txt`:

```txt
# title: Еда

vesi | вода
kahvi | кофе | ка́хви
```

Topic labels and their order are in `words/categories.txt`:

```txt
food | Еда
```

Row order in that file is the order of the topic buttons and the order of cards in the «Все» deck. `# title: Еда` in the topic file is the heading. If a topic file exists but is missing from `categories.txt`, the label is taken from `# title:` and the topic is appended at the end.

The «Знаю» mark is stored by the Finnish phrase, so each Finnish line must be unique.

## Install on iPhone

The site is a standalone web app. After it has been opened once while online, the cards also work offline. A newer version replaces the saved copy automatically the next time the app is opened online.

1. Open https://inser7.github.io/finnish-cards/ in Safari.
2. Tap **Share** (Поделиться).
3. Tap **Add to Home Screen** (На экран «Домой»).
4. Tap **Add**. The icon is labeled **Suomi**.

The 🔊 button speaks the Finnish phrase. On iPhone, a clearer Finnish voice can be downloaded in Settings → Accessibility → Spoken Content → Voices.

## Saved progress

«Знаю» marks, the «Сначала по-русски» and «Скрыть выученные» switches, and the selected topic are stored in this browser (`localStorage`, key `fi-flashcards-progress-v1`). They do not show up on another device or in another browser on their own.

The home-screen app keeps its own storage. Progress saved in Safari does not appear in the installed app, and progress in the installed app does not appear in Safari.
