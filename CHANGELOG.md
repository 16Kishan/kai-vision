# Changelog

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
