# KAI Vision — system design

## Design goals

1. Make studying possible without registration or paid APIs.
2. Preserve page numbers so the learner can verify retrieved passages.
3. Keep notes local by default; offer deliberate, authenticated backup.
4. Keep the deployment small enough for a student portfolio.

## Data flow

1. The browser reads selectable text from PDF pages or a TXT file.
2. The engine indexes sentences and ranks results by keyword overlap.
3. Source excerpts link back to extracted pages. The optional browser model uses the excerpts to draft explanations.
4. Practice generates questions from definition patterns and tracks quiz attempts, missed terms and flashcard due dates.
5. The planner aggregates actual quiz results and flashcard due dates across all documents; its seven-day calendar uses local day boundaries.
6. Local study data persists in browser storage. JSON export/restore offers portability.
7. In the Cloudflare edition, Better Auth handles Google OAuth. Authenticated backup operations are scoped to the signed-in user.

## Backend API

| Endpoint | Purpose | Authentication |
| --- | --- | --- |
| `/api/auth/*` | Better Auth sign-in, callback, session and sign-out | Varies by auth route |
| `GET /api/backup` | Return snapshot metadata | Required |
| `GET /api/backup?download` | Return snapshot payload | Required |
| `PUT /api/backup` | Create or replace snapshot | Required + same-origin + revision |
| `DELETE /api/backup` | Delete the snapshot | Required + same-origin + revision |

## Database model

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

The owner field is derived from the verified session, rather than from the client request. The verification table stores short-lived OAuth flow state. Signed OAuth state cookies and PKCE protect the redirect flow. Mutations require the matching revision; conflicts return 409 to prevent silent overwrites.

## Verification strategy

The test suite includes engine, JSON validation, D1 integration and authenticated API round-trip tests. It uses test-only identities and temporary local D1. Google sign-in has also been checked on the deployed Worker; a live upload of real study notes is intentionally not required for automated tests.

## Future work

- Optional OCR for scanned documents.
- Better question quality and multilingual extraction.
- Structured export formats and improved accessibility.
- Broader browser and device coverage.
