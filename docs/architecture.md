# KAI Vision — System design

KAI Vision is a local-first study workspace with optional authenticated cloud synchronization. The static edition needs no server account; the Cloudflare edition serves the same study engine and a small, same-origin API.

## System overview

```mermaid
flowchart LR
    subgraph Device["Student's browser · offline capable"]
        Files["PDF, TXT, images"] --> Extract["PDF.js / local English OCR"]
        Extract --> Library["Extracted pages"]
        Library <--> Local[("localStorage")]
        Library --> Engine["Study engine"]
        Engine --> Search["Ranked excerpts + page citations"]
        Engine --> Practice["Quizzes, exams, flashcards"]
        Practice --> Local
        Local --> Planner["Revision & subject analytics"]
        Local <--> JSON["Portable JSON backup"]
        SW["Service worker"] --> Shell["Public app shell"]
    end
    Local <-->|"Opt-in backup / sync over HTTPS"| Worker["Cloudflare Worker"]
    Worker <-->|"OAuth / session"| Google["Google OAuth"]
    Worker --> D1[("D1 · per-account snapshot")]
```

- **Import:** PDF.js extracts selectable text; scan-only pages and supported images can use self-hosted Tesseract English OCR. Original files are not uploaded to the Worker.
- **Retrieval:** tokenize source sentences, rank exact matches using query-term coverage, rarity and phrase overlap, preserve document identity and page number. This is lexical retrieval, not an embedding database or an LLM answering from memory.
- **Practice:** generate rule-based questions from note excerpts; save completed quiz/exam history, missed concepts and flashcard state.
- **Scheduling:** adapt intervals using Again/Hard/Good/Easy ratings; recommend due returning cards before new ones. Planner aggregates scheduled reviews and weighted quiz/exam accuracy. A 30-day calendar can show answered quiz/exam questions, daily flashcard ratings recorded from v1.6.0 onward, or combined activity.
- **Offline:** cache public assets, including PDF/OCR tools. Local state and original source excerpts never enter the service-worker cache.
- **Cloud:** optional sign-in and backup/sync transfer the extracted library snapshot, not PDF binaries. The local-only edition does not need a cloud account.

## Backup and sync

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as Worker
    participant D as D1
    B->>W: GET /api/backup (session)
    W->>D: Read metadata for authenticated owner
    D-->>W: Revision or empty
    W-->>B: Snapshot metadata (no-store)
    B->>W: PUT /api/backup (If-Match + owner precondition)
    W->>D: Conditional insert/update for owner
    alt Revision matches
        D-->>W: New revision
        W-->>B: New revision + saved time
    else Revision changed or deleted
        W-->>B: 409 conflict
        Note over B: Pause sync; preserve local copy
    end
```

Automatic uploads require explicit opt-in and an active browser session. Remote changes are detected; downloading/replacing the local library requires user confirmation. Simultaneous edits do not auto-merge. Manual exports remain available during conflicts.

| Endpoint | Purpose | Authentication |
| --- | --- | --- |
| `/api/auth/*` | Better Auth sign-in, callback, session and sign-out | Depends on auth route |
| `GET /api/backup` | Return snapshot metadata | Session required |
| `GET /api/backup?download` | Return snapshot payload | Session required |
| `PUT /api/backup` | Create (`If-Match: new`) or update snapshot | Session, same origin, revision |
| `DELETE /api/backup` | Delete snapshot | Session, same origin, revision |

The owner is derived from the verified session. Mutations can carry the expected account header (`X-Kai-Sync-Owner`) to refuse a changed account. UTF-8 payloads above 1.5 MB are rejected. Backup API responses are private/no-store.

## Data model

```mermaid
erDiagram
    USER ||--o{ SESSION : has
    USER ||--o{ ACCOUNT : links
    USER ||--o| BACKUPS : owns
    BACKUPS {
        text owner PK
        text revision
        integer saved
        text payload
    }
    VERIFICATION {
        text identifier
        text value
        date expiresAt
    }
```

Browser library snapshots include named documents, extracted pages, subjects, practice history, card scheduling state, bounded daily recall counts, missed terms and optional annotations/bookmarks. Focus timer history, assignments and daily goals are device-local and not part of the cloud snapshot.

## Engineering trade-offs

| Decision | Benefit | Limitation |
| --- | --- | --- |
| Browser-side parsing and retrieval | Private by default; usable offline | Browser memory/storage limits; lexical rather than semantic matching |
| One revisioned snapshot per account | Simple sync conflict detection and bounded storage | No automatic multi-device merging |
| Rule-based questions and self-rated reviews | Explainable and no paid model dependency | Question quality varies with the input; recall scores are not exam accuracy |
| Static site plus serverless auth/backup | Small deployment and no always-on server | Free hosting quotas apply; local-only edition has separate browser storage |
| Local OCR | No recognition service or API key | English scan model; recognition errors possible |

## Repository map

| File | Responsibility |
| --- | --- |
| `app.mjs`, `desk.css` | Study desk UI and navigation |
| `engine.mjs`, `ocr.mjs` | Source indexing, lexical retrieval, question generation, local OCR |
| `review.mjs`, `planner.mjs`, `exam.mjs` | Scheduling and practice analytics |
| `notebook.mjs`, `focus.mjs` | Annotations, reports, assignments and focus timer |
| `backup.mjs`, `integrity.mjs`, `sync*.mjs` | Validation, recovery and revision-aware sync |
| `sw.js`, `manifest.webmanifest` | Offline shell and installability |
| `backend/worker.mjs`, `backend/migrations/` | Authentication, backup API and D1 schema |
| `tests/`, `*.test.mjs`, `.github/workflows/ci.yml` | Browser, unit and local D1 integration tests |

## Verification

CI checks both editions with synthetic files, responsive layouts, offline imports (including OCR), completed practice, reports, and multi-device sync/concurrency scenarios. API tests use temporary local D1 and test-only users. These are automated regression checks, not a third-party security audit. See [security notes](../SECURITY.md) and [deployment steps](../backend/README.md).
