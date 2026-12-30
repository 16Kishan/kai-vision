# Changelog

## 1.10.0 — Portable exam timetables

- Include exam countdown plans in JSON and Cloudflare backups.
- Allow timetable uploads through opt-in, revision-aware sync. Existing sync users approve the expanded data scope separately.
- Preserve local timetables when restoring older snapshots and propagate explicit plan removal.

## 1.6.0 — Flashcard activity history

- Record daily recall rating counts in library snapshots, retaining up to 366 recorded days per document.
- Switch between quiz/exam, flashcard and combined consistency views with separate activity totals.
- Include recorded review activity in offline reports; no historical ratings are fabricated.


## 1.5.0 — Subject performance and practice consistency

- Subject-level practice accuracy, attempts, due cards and recent active days.
- Thirty-day practice calendar, answered questions, and current/longest streaks.
- Expanded offline revision report; no new storage schema or analytics service.


## 1.4.0 — Adaptive revision recommendations

- Show new and returning due cards separately and aggregate the latest self-ratings across documents.
- Recommend a one-click session of up to ten cards, prioritizing due returning material and weaker decks.
- Show the next scheduled review when caught up; include new recall metrics in offline reports.


## 1.3.0 — Library-wide cited search

- Search all locally available documents or just the current document.
- Rank exact excerpts across the selected corpus, with document names and page references.
- Open source pages directly in the notebook; no new cloud requests or paid APIs.


## 1.2.0 — Cloud library sync

- Explicit opt-in automatic uploads of saved notes, annotations, bookmarks and study progress to the signed-in account.
- Revision-aware cloud-change detection and conflict/deletion pause, user-approved pulls, account binding and sync-off controls.
- No silent local replacement, no automatic merge; manual backups stay available when sync is off.

## 1.1.0 — OCR update

- Local English OCR for scan-only PDF pages and PNG/JPEG/WebP images; no paid API or upload.
- Progress, cancellation, bounded raster size and a 20-scan-page limit per import.
- Same-origin WebAssembly assets precached for offline OCR. Recognition may be inaccurate; selectable PDF text is preferred.

## 1.0.0 — 2026-12-24

First stable portfolio release of KAI Vision, a local-first study workspace.

- Page-cited PDF/TXT retrieval, extractive summaries, mixed and weak-topic practice, and optional browser-local model explanations.
- Adaptive flashcards, revision planner, timed exams and daily study goals.
- Notebook annotations, bookmarks, manually authored text documents, and downloadable revision reports.
- Study space with focus timer, breaks, monthly calendar and assignment tracking.
- Installable offline PWA; local JSON backup and optional Google OAuth / Cloudflare D1 manual backup.
- Responsive black-and-gold interface and automated engine, integration and browser tests.
- Release hardening: linear quiz deduplication, more efficient summary selection, safe missed-term counters, local-library recovery, explicit content security policy, and actual-byte upload limits.

### Known limitations

Scanned PDFs require OCR before import. Questions and recommendations are rule-based; optional browser AI is experimental and browser-dependent. Cloud backups are manual snapshots, limited to 1.5 MB, not real-time sync. Study space and goal data remain browser-local. Browser storage may be cleared or evicted. Testing is automated in Chromium and local D1; this is not an independent security audit.
