<p align="center">
  <img src="./kai.png" width="108" alt="KAI Vision logo">
</p>
<h1 align="center">KAI Vision</h1>
<p align="center">A local-first study workspace for students · v1.6.0</p>
<p align="center">
  <a href="https://kai-vision.kishan0011sharma.workers.dev/">Live demo</a> ·
  <a href="https://16kishan.github.io/kai-vision/">Local-only edition</a> ·
  <a href="./docs/architecture.md">Architecture</a> ·
  <a href="./CHANGELOG.md">Changelog</a>
</p>

[![KAI Vision CI](https://github.com/16Kishan/kai-vision/actions/workflows/ci.yml/badge.svg)](https://github.com/16Kishan/kai-vision/actions/workflows/ci.yml)

## Overview

KAI Vision turns lecture notes into searchable, page-cited passages, practice quizzes and scheduled flashcards. It works without an account for local study. Optional Google sign-in enables manual cloud backup and opt-in library synchronization across devices.

The project combines browser-side text processing with a serverless backend, focusing on source traceability, privacy and low operating cost. No paid AI service is required; optional cloud features use the configured Cloudflare free plan within its limits.

**Portfolio engineering:** explainable retrieval, local OCR, adaptive scheduling, a service-worker offline shell, revision-safe sync, Google OAuth and automated testing.

## Product preview

![KAI Vision landing page with the original metallic brand mark](docs/screenshots/landing.jpg)

**Cited retrieval** — ask a question, review an exact source excerpt, and open the referenced page.

![Search results and source page panel](docs/screenshots/cited-search.jpg)

**Revision intelligence** — subject-level practice performance and a 30-day activity calendar.

![Practice consistency calendar and subject performance dashboard](docs/screenshots/performance.jpg)

*Screenshots were captured from the v1.5.0 application in CI. The populated dashboard uses synthetic demo data, not actual learner records.*

## Features

| Feature | Description |
| --- | --- |
| Installable PWA | Install from compatible browsers; offline access after the first successful online visit. |
| Document library | Import selectable-text and scanned PDFs, TXT files and English scan images, search by titles or subjects, sort, edit note details and read extracted pages. |
| Cited search | Search the current document or the full library offline; rank excerpts across the selected corpus and open exact document/page citations. |
| Study summary | Select diverse, important excerpts with original page citations and copy the summary. |
| Local AI | Optional browser LanguageModel explanations when supported; always verify against the excerpts. |
| Practice quizzes | Mixed fill-in and description questions, adjustable length and priority for previously missed terms. |
| Adaptive flashcards | Due, weak-term and all-card queues; four recall ratings and adaptive intervals. |
| Timed exams | Answer review, deadline-based submission and daily question goals. |
| Notebook | Page-linked annotations, bookmarks and text document creation. |
| Study space | Focus timer, break mode, monthly calendar and assignment tracking. |
| Revision report | Download a plain-text report of actual library and practice metrics. |
| Revision planner | Seven-day review schedule, due cards, document priority, and weak topics across the entire library. |
| Practice dashboard | Subject-wise weighted accuracy, due cards, answered questions, and a 30-day practice calendar. |
| Cloud backup & sync | Google OAuth, isolated D1 storage, optional automatic uploads, cloud updates with explicit approval, manual backup and restore. |
| Portable data | Export and restore a JSON file without an account. |

## Try it

1. Open the [live study desk](https://kai-vision.kishan0011sharma.workers.dev/desk.html).
2. Select **Ask notes** and ask "What is deadlock?" using the included operating systems sample.
3. Open the page 2 citation, take a quiz, then review a flashcard.
4. Import your own PDF or TXT when ready.
5. Open **Profile** for an optional local export or cloud backup.

## Architecture

```mermaid
flowchart LR
    PDF[PDF / TXT / scan images] --> Browser[PDF.js / local OCR + study engine]
    Browser --> Local[(Local browser storage)]
    Browser --> Search[Page-cited search and practice]
    Browser -->|Optional backup or sync| Worker[Cloudflare Worker]
    Google[Google OAuth] -->|Authentication| Worker
    Worker --> D1[(Cloudflare D1)]
```

| Layer | Technology |
| --- | --- |
| Frontend | HTML, CSS, JavaScript ES modules |
| PDF and image processing | Mozilla PDF.js, Tesseract.js English OCR |
| Study engine | Relevance-ranked retrieval, extractive summaries, rule-based questions, spaced repetition |
| Optional AI | Browser LanguageModel API |
| Backend | Cloudflare Workers, Better Auth |
| Storage | localStorage and Cloudflare D1 |
| Testing | Node.js test runner, Wrangler local D1, Playwright Chromium, GitHub Actions |

See [system design and API details](docs/architecture.md) and [backend setup](backend/README.md).

## Run locally

Requires Python 3 for the static server and Node.js 24 for the backend tests.

```bash
git clone https://github.com/16Kishan/kai-vision.git
cd kai-vision
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000`. Local study works without secrets. Do not open the HTML directly because browsers restrict JavaScript modules on file URLs.

## Tests

```bash
cd backend
npm ci
node --test worker.test.mjs ../*.test.mjs
node build.mjs
```

Browser CI also generates a downloadable screenshot artifact from an isolated synthetic demo fixture. To reproduce screenshots, use the Playwright version in CI and run `node tests/portfolio-screenshots.cjs` with Playwright available via `NODE_PATH` or local installation.

Browser CI checks both editions, six viewport widths, synthetic PDF/TXT import, notebook and assignment persistence, timed exams, adaptive flashcards, report download, recovery and offline operation with the test origin disconnected.

The tests cover library filtering and sorting, calendar-based revision planning, performance aggregation, citation page numbers, unknown queries, flashcard generation, backup validation, OAuth state and replay protection, cross-user access isolation, authenticated backup/restore, revision conflicts and sign-out. Tests use synthetic data and temporary D1, never the production database.

## Install and offline study

Open the study desk online at least once and wait for **Offline ready** in the footer. Use **Install app** (or the browser’s install/Add to Home Screen option). Once ready, the library, search, quizzes, planner, PDF/TXT/image processing and local backup work offline. Sign-in, cloud backups and optional model downloads need connectivity. Browser storage may be evicted; keep backups.

For releases: bump the `RELEASE` constant in `sw.js` whenever changing a cached shell asset. Updates are activated through the footer or after all old tabs close.

## Privacy and limitations

- Text extraction and study progress stay in this browser by default, not on a server. The service worker caches only public application assets, never notes, authentication responses or cloud backups.
- Google OAuth is optional. Cloud backup and opt-in sync upload extracted text, display name, annotations, bookmarks, exam timetables and progress only when requested, not original PDF binaries. Focus history, assignments and daily goals remain device-local.
- Imported files are limited to 20 MB and 200 PDF pages, subject to browser storage capacity. Built-in English OCR recognizes scan-only pages and PNG/JPEG/WebP images, up to 20 scanned pages per import. Pages with selectable text keep that text. OCR can make mistakes, especially with handwriting, equations, small print and non-English content; verify against the original. The self-hosted OCR model adds about 5 MB to the offline shell.
- A cloud library is one revisioned snapshot per account, limited to 1.5 MB. In Profile, explicitly enable automatic sync to upload saved changes while online. Updates from another device are detected and require confirmation before replacing the local copy. If both devices have edited or the remote copy was deleted, sync pauses; export a local backup and choose which copy to keep. No automatic merges, background uploads after the browser closes, or synchronization of focus history, assignments and goals. Sign-out disables sync on this device. A server-side owner precondition blocks writes if the signed-in account changes.
- Rule-based quizzes may be imperfect. Optional local AI depends on browser and device support and can make mistakes.
- Clearing browser storage removes local notes. Keep backups, and avoid confidential data on shared devices.

The [backend guide](backend/README.md) explains deployment, environment variables and OAuth troubleshooting. Never commit secrets or personal notes.

## Security and release

See [SECURITY.md](SECURITY.md) for the security model, recovery guidance and reporting. See [CHANGELOG.md](CHANGELOG.md) for version history and [GitHub releases](https://github.com/16Kishan/kai-vision/releases) for tagged builds. The project has automated checks, not a third-party security audit.

## Credits

Tesseract.js and English language data are bundled with [licenses and attribution](ocr-assets/README.md); OCR runs locally without an API key. Mozilla PDF.js is bundled under the Apache 2.0 license; see [PDFJS-LICENSE](PDFJS-LICENSE). The legacy local-only edition includes the Supabase SDK under its accompanying [license](SUPABASE-LICENSE). The live cloud edition uses Cloudflare D1 and Better Auth.

### Timed exams and study goals

Open **Exam** in the study desk to choose a question count and time limit from the current notes. Answers can be changed until submission or time expiry. Results include the score, unanswered questions and the original source passage/page for each answer. Completed exams count toward quiz history and weak-topic practice.

Set a daily answered-question goal and review seven days of activity across your library. Completed-attempt history is included in normal backups; the goal setting stays on the current browser. Leaving/reloading an unfinished exam discards that attempt (with a browser warning when supported). These tools work offline after the application cache is ready.

### Adaptive flashcards

The Flashcards tab has three queues: due reviews, weak terms (previous quiz misses or self-rated recall lapses), and all cards. Select a session length, reveal the original answer and source page, then rate **Again**, **Hard**, **Good**, or **Easy**. The next review interval adapts to the previous interval and rating; Again reschedules after ten minutes, and intervals are capped at 90 days. Each rating is saved immediately, including if a session is ended early. The planner displays library-wide review coverage, new versus returning due cards, latest self-rating distribution and a recommended session of up to 10 cards. Due returning cards are prioritized before new material; when caught up the planner shows the next scheduled review time. Latest self-ratings are not objective exam accuracy. The planner also shows all-time subject-level quiz/exam accuracy, due cards and a 30-day calendar of completed practice with active days and streaks. Switch the calendar between completed quizzes/exams, recorded flashcard ratings and combined study activity. Daily flashcard counts are saved from v1.6.0 onward (up to 366 recorded dates per document); earlier ratings are not reconstructed. Original quiz accuracy remains separate. Legacy dated attempts are matched against the current device locale. Older review records remain compatible.

### Notebook and revision reports

The **Notebook** lets you create text documents, bookmark any source page, and write editable personal annotations beside extracted notes. Annotations save when leaving the editor or using Save notes. Imported and typed source pages remain unchanged to preserve citations and existing review history. Bookmarks and annotations are included in the existing manual JSON/cloud backups. The Planner's **Download report** exports a plain-text revision report with actual library, practice and review metrics, without source passages or personal annotation contents. These features work offline when the app shell is cached.

### Study space

Open **Study space** for a configurable focus timer with pause, resume and reset, an optional five-minute break, a monthly calendar and assignment tracking. The timer uses an absolute deadline rather than counting browser ticks; completed focus sessions contribute to the day's total, while breaks do not. It continues while browsing the app and recovers on reload. Calendar dates use the device's local time. Assignments can be added, completed, reopened or removed. These features work offline; their timer history and assignments are local to this browser and not included in library backups. No reminders or background notifications are sent.

### Exam timetable portability

Exam plans are included in JSON and manual cloud backups. Enable automatic sync in Profile, or choose **Include exam timetable** if you enabled sync before this release. Remote changes still require explicit approval. Removing a plan syncs its removal. Legacy backups without timetable data leave the current plan unchanged. Keep up to 20 exams. Check off today’s sessions in Planner and switch exams to view their schedules. Changing topics or the exam date restarts that plan. Update every device before syncing multiple exams.

Unchecked study days carry unfinished topics forward when Planner reopens. Remaining topics share the available days, keeping each daily time slot fixed. The selected timetable flags overlapping study slots. Change the start time under Edit plan to resolve them.

When slots clash, use the suggested time to move the selected daily session to the nearest available KAI Vision slot. External calendars are not checked. Export calendar previews unchecked sessions for selected exams over 1, 7, 14 or 30 days starting today. Download the .ics file in local time. In Google Calendar on desktop, use Settings → Import & export → Import. This is a snapshot. Importing again may duplicate events.

### Asking follow-up questions

Ask notes shows cited excerpts offline. Short follow-ups such as “Explain it simply” reuse the previous sources. Check “Use previous answer’s sources” to force that context. Local AI optionally drafts answers on supported browsers using up to three prior questions and four numbered excerpts. Verify the draft against the clickable page references. The view retains ten turns in memory. New chat, changing scope or leaving the view clears the thread.

### Lecture Notepad

Open Notepad in the desk to draw or type. Enable Pen only for stylus input. Read ink runs local English OCR and works best with printed letters. Correct the text in Key points before using the automatic recap or quiz. For precise questions, type one Term = definition per line. Page progress tracks answers and skips, with missed terms listed for review.

Pages, ink and quiz history stay in this browser's local storage and are separate from library sync. Export notebook saves a JSON copy. Add text to Library copies only the reviewed text into a new document after confirmation.

On Cloudflare, sign in through Profile and choose Enable Notepad sync separately on each device. The Worker initializes a dedicated D1 table on first use. The full notebook has a separate 1.5 MB cloud limit. Sync checks on open, focus, reconnect and after edits while Notepad is open. Sync now can combine conflicting copies after confirmation. Different versions count as separate pages in reports. Turn off Notepad sync stops future checks on this device and leaves the cloud copy in place. Local-only builds do not offer this option.

Wide screen expands the editor across the browser. Choose a paper pattern, pen width or highlighter, then zoom up to 300% and use Pan to move around. On small screens swipe the tool row for more options. Save (Ctrl/Cmd+S) writes locally and requests sync if enabled. Save PDF exports the current lecture as image pages including ink and typed points. Page options include PNG, duplicate without scores, clear ink, delete and import. Import appends pages from exported JSON. Export notebook preserves all editable pages and scores.

Full-screen writing opens from Wide screen or zooming in. The sheet covers the viewport without stretching ink. Use Pan for hidden edges. Writing settings contains Save, PDF, pen and paper choices and Move toolbar. The last icon returns to the desk. Where native fullscreen is unavailable the editor uses the browser viewport.

Read handwriting is a separate opt-in Cloudflare tool. Signed-in users can confirm sending a PNG of visible ink to Workers AI (Gemma 4) for an editable transcription. The endpoint records a shared daily attempt count (20 per UTC day), with no transcript storage by the endpoint. Usage consumes the account's Workers AI allowance. Review output for errors. Read ink remains local. Tests simulate model output and never send notes to inference.

Use Notepad → Organise page to assign a semester, subject and optional chapter. Folders appear when they contain pages. New pages inherit the current location. Click the folder path to move a page or return it to Unfiled without deleting its ink or scores. Find notes filters by each level and searches folder names. Folder paths are included in notebook exports and optional Notepad sync.

Planner → Exam prep builds a timetable from a manual syllabus or a Notepad subject. Import takes a snapshot of the chapters, using lecture titles where a chapter is missing. Latest misses or skips per term on any page flag its chapter for review. Adjust the priority checkboxes before saving. Starred chapters come first, take twice the share of a mixed session and recur more frequently in review cycles. Reimport to refresh the snapshot. Only the syllabus and stars enter the timetable, never the handwritten strokes.

### Doubt Solver
Open Ask notes and choose a document, the library, saved Notepad key points or both collections. Handwriting is searchable after reviewed text is added to Key points. Source search and quick recall work offline. Optional explanations use the browser's on-device LanguageModel API when available. The browser may need to download a model. The solver never sends questions or passages to a server. Numeric citation checks validate reference numbers only. Compare the answer with the original passages.

Dashboard combines completed focus sessions, seven days of practice, upcoming exams and subject scores on this device. Library misses are historical. Notepad uses the last result per term on each page.

Today’s revision on Dashboard suggests 15, 30 or 60 minute budgets using scheduled exam topics, missed Notepad terms and due cards. Estimates assume one minute per card. Partial exam blocks leave the full session unchecked.

Notepad → Lecture mode edits the current page. Finish lecture extracts up to four source sentences and eight concepts for practice. Ink requires reviewed text in Key points. Quiz answers use the existing page history.

Notepad tools support custom pen and highlight colours, widths 1–12, lines, rectangles and ellipses. Lasso selects whole strokes intersecting the loop. Move places them at the next tap. Continue inserts a separate sheet in the same folder. Auto page starts another sheet when a pen stroke ends in the bottom strip. Storage limits still apply. Save PDF exports the current sheet. Export pages combines selected sheets or a folder in notebook order into one image-based PDF, entirely on device.

### Annotate PDF

Open Notepad → Annotate PDF and select an unlocked PDF. Use Pen, Highlight, Eraser or Pan. Pen only ignores non-stylus input. Ink is stored locally by file digest and restored when the identical file is reopened in the same browser. The original PDF is never added to notebook sync. Download annotated PDF flattens all pages to images at up to 2400 pixels on the long side. Text selection, links and interactive forms are lost in the copy. Keep the original file.

Use the page number and Go to jump within a PDF. Quick links lists bookmarks and pages with saved strokes. Bookmarks are local to the identical PDF in this browser and are excluded from the flattened download.

Notepad → Annotate PDF → Split screen keeps the current Notepad page beside the PDF, or below it on narrow portrait phones. Each pane has separate drawing tools, page navigation, zoom and undo. Scroll the toolbars for more controls. PDF only restores the regular PDF view. PDF downloads include PDF marks only. Notepad retains its own save, sync and export settings.

Lasso → Read selection previews only ink inside the loop, with erasures applied. Read on device uses local English OCR. When cloud handwriting is available, Send ink and read sends the preview image after confirmation. Review the draft before adding it to Key points.

Clean up ink applies to the last pen stroke or whole strokes selected with Lasso. Smooth writing reduces minor wobble. Fit shape recognises single-stroke straight lines, axis-aligned boxes and ellipses. Use Undo immediately to restore the original. Highlighters and erasers are skipped.

### Writing tools

- Pen smoothing defaults to Smooth. Natural keeps raw points. Extra smooth applies a second pass on lift.
- Pixel eraser rubs out part of the ink. Object eraser removes whole strokes crossed during a gesture. Choose a size, or tap a pastel swatch for a highlighter.
- Use Lasso or Select all ink, then drag inside the dashed box. Copy, Cut, Duplicate and Paste ink work within this open Notepad, including across pages. Pixel-erased portions are approximated as visible stroke fragments when pasted.
- Clear all ink clears the current drawing only. Undo and Redo keep up to 40 recent edits per page while Notepad stays open. New page appends a blank sheet. Use Continue, Insert before, Duplicate page or Move earlier/later to organise the notebook.
- Under Key points, select text and copy it, or move selected lines with arrows or the drag handle.

Wide screen and split view repaint the visible area at display density, capped at 8 million pixels and 4096 pixels per edge. Zooming replays saved points. OCR and PDF/PNG exports still use the entire sheet. The toolbar slider controls pen, highlighter and eraser widths. Writing settings includes monoline, a ruler snapping to 15° increments, whole-highlight erasing and optional return to the previous brush.
