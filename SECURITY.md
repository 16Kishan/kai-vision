# Security and privacy

KAI Vision is local-first. Notes and progress remain in the browser unless a user explicitly exports or backs up the library. Assignments, focus history and daily goals are device-local.

The deployed cloud edition derives backup ownership from the authenticated session, requires the same origin and a matching revision for mutations, limits upload size to 1.5 MB (actual streamed UTF-8 bytes), and returns backup responses with private/no-store caching. The service worker precaches a public shell allowlist rather than private API data. OCR uses a self-hosted English model and WebAssembly (permitted for the study desk only), with no remote recognition calls. HTML documents restrict scripts to the same origin and disable embedded objects; inline style attributes are used for progress visualizations. Local-only Supabase configuration is disabled by default.

If a local library cannot be parsed or validated, recovery mode preserves its original stored value and offers an export. Restore a known-good backup through Profile after exporting the original. Avoid confidential notes on shared devices, keep backups private, and never commit OAuth credentials, cookies, or real student data.

Report suspected vulnerabilities privately through GitHub's repository security reporting feature if enabled, or contact the repository maintainer without including live credentials, real notes, or unnecessary personal information. Do not test against other users' accounts or production data. Automated tests use temporary D1, synthetic notes and test-only users; the project has not undergone an independent security audit.
