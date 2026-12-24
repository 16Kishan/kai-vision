# KAI Vision on Cloudflare

The Worker serves the study desk and API on a single origin. The existing GitHub Pages site stays local-only. Browser storage belongs to each origin. Use Profile → Export JSON on the old site and Restore file on the new one before uploading. Never commit backups.

## Local checks
Use Node 24 in this directory. Run npm ci, node build.mjs, node --test worker.test.mjs and npx wrangler deploy --dry-run. The build copies an explicit list of static files and substitutes the Cloudflare profile. Tests use transient D1 and dummy OAuth credentials.

## First deployment
1. Select the Free account in Wrangler. Create a dedicated D1 database with npx wrangler d1 create kai-vision-db. Replace the placeholder database_id in wrangler.jsonc with its ID.
2. Run npx wrangler d1 migrations apply DB --remote and check the target before confirming.
3. Run node build.mjs and npx wrangler deploy. The API fails closed until all required settings are present.
4. Set BETTER_AUTH_URL to the exact HTTPS Worker origin without a trailing slash. Register a Google OAuth web client with that origin and the redirect URI ending in /api/auth/callback/google.
5. Use Worker secrets for GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and BETTER_AUTH_SECRET (a randomly generated secret of at least 32 bytes). Never add values to source control. Publish the configured version.
6. Check Profile → Continue with Google. Test sign-out, consent, backup and restore with sample notes before sharing. Backups are manual and limited to 1.5 MB. D1 stores extracted text and progress, not PDF binaries. Sign-out leaves the browser copy in place.

## OAuth callback troubleshooting
Start a fresh sign-in in the same browser tab and complete it within ten minutes. Avoid refreshing or reopening the provider callback URL. If a state error occurs, return to the Profile screen and begin a new flow. State and cookie verification must remain enabled; a repeated or missing state is rejected by the regression tests.
