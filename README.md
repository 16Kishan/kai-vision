# ✦ KAI Vision

A browser-based study desk for turning lecture notes into cited passages, practice quizzes and scheduled reviews. No account, paid API, analytics or build step.

## Run locally

From this directory run `python3 -m http.server 8000 --bind 127.0.0.1` and open http://127.0.0.1:8000 in a recent Chrome browser. Opening the HTML file directly will block JavaScript modules.

Try **Ask notes** → “What is deadlock?” → **p. 2**. Check the original passage, then take a quiz. Import a selectable-text PDF or TXT and assign a semester in Library.

## How it works

- Mozilla PDF.js extracts text page by page inside the browser. The reader shows extracted text without the original layout.
- The overview ranks sentences by document frequency with a length adjustment. Search ranks keyword overlap and returns up to four source passages.
- Optional local generation passes those excerpts to the browser LanguageModel API. Availability depends on hardware, browser and model download. Always verify the draft against the excerpts.
- English definition patterns and keyword masking produce practice questions. Distractors come from other terms in the document. Some questions may be ambiguous.
- Correctly recalled cards double their interval up to 30 days. Missed cards are due next session.

## Storage and limits

Extracted text and scores live in localStorage on the same browser profile and origin. Clearing site data removes them. Avoid confidential files on shared devices. Keep backups. The importer accepts up to 20 MB and 200 PDF pages, subject to browser storage. No OCR, cloud sync or account system.

## Tests and publishing

Run `node --test engine.test.mjs` with Node 22+. For GitHub Pages, put these files at the root of a public repository. Select Settings → Pages → Deploy from a branch → main → / (root). Keep personal notes outside the repository.

Bundled PDF.js modules are distributed under Apache 2.0. See PDFJS-LICENSE.
