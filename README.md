# People Year · ТИАН-Трейд

Frontend: GitHub Pages. Backend: Supabase Edge Function `people-api` with an atomic, service-role-only PostgreSQL RPC. Data stays in the private `people` schema. The original Python server is retained for Railway rollback.

## Deployment

Production URL: https://surniiyka-cloud.github.io/People_year/
Admin: https://surniiyka-cloud.github.io/People_year/admin/
Supabase project: gsxroprhnimtrzjhvuah. No API key is needed in the frontend. The Edge Function uses only Supabase's built-in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment secrets.

1. Apply `supabase/people_schema.sql` for a fresh database, then every SQL file in `supabase/migrations/` in filename order. Never reset an existing database.
2. Set the administrator bcrypt hash in `people.admin_credential` using a trusted management connection. Do not put passwords, hashes or migration data in Git.
3. Deploy `supabase/functions/people-api/index.ts` as `people-api`, with JWT gateway verification disabled: this function authenticates its own 256-bit bearer sessions. Both the SQL RPC and underlying tables reject anon/authenticated access.
4. Run `node --test tests/static.test.mjs`, `deno check supabase/functions/people-api/index.ts`, and `node scripts/build.mjs`. Publish only `dist/`.
5. Pages Source is GitHub Actions. `.github/workflows/pages.yml` tests and publishes only the static `dist/` directory on every push to main. The gh-pages branch retains the initial verified static snapshot.

## Private data migration and restoration

Use Node 24+: `node scripts/prepare-import.mjs --sqlite PATH_TO_BACKUP PRIVATE_SQL_OUTSIDE_REPO`. The command reads SQLite in read-only mode, checks integrity and foreign keys, then prepares one transaction that refuses a nonempty target. Apply that private SQL through a trusted database connection; never upload it to GitHub, Actions artifacts or Pages. For a JSON backup downloaded from the admin panel, use `--json` instead. Admin credentials and sessions are deliberately excluded from backups. A restore into a new project requires recreating the admin credential separately.

Compare every restored row, including IDs, code hashes, used flags and ballot candidates. A matching backup does not by itself prove the live Railway database has no newer writes. The supplied backup and a fresh live Railway backup were both fully reconciled before Railway was stopped.

## Behavior and privacy

All original admin tabs, employee editing/activation, code generation/reissue/revocation, seasons, test reset, turnout, Google Forms archive matching and XLSX import/export are preserved. Issuing or reissuing codes with All Departments selected downloads one ZIP with a separate XLSX per department, each containing only its own employees. A selected department or individual employee still downloads one XLSX. Empty departments have no file. Department filenames support Cyrillic, sanitize reserved filename characters, and remain distinct after sanitization. The API retains its combined XLSX field for browser tabs opened before the update. XLSX exports neutralize formula prefixes. Uploads have compressed/decompressed size and worksheet limits. Backup format is now JSON, rather than SQLite.

New codes contain four cryptographically random symbols from ABCDEFGHJKLMNPQRSTUVWXYZ23456789 (32 symbols, 1,048,576 combinations). Login is case-insensitive. Existing long codes retain their SHA-256 hashes and remain valid. Only code hashes are stored; issued hashes are reserved permanently, including after revocation/restart, to avoid reassigning an old code to another person. Recovery backups include the issued_code registry. Random codes are shown only on issue. Sessions last one hour, are stored as hashes in PostgreSQL, and survive function restarts. The frontend keeps its bearer token in sessionStorage, isolated to its browser tab. Never include the token in a URL. Login rate limits persist in PostgreSQL (12 attempts per IP / 5 minutes, 180 globally).

Each voter chooses exactly three different employees and submits all choices together. Already selected employees disappear from the other search fields. The API accepts a `candidates` array of exactly three distinct active employee IDs, rejects self votes and malformed or partial submissions, and atomically records three equal votes with one participation flag under a transaction lock. Turnout counts people; rankings count each candidate choice. Each choice contains only a random ID, season and candidate, with no voter ID, grouping ID or timestamp. Repeated submissions, inactive voters, revoked sessions and closed seasons are rejected server-side. Organizers can view candidate vote totals and export rankings throughout voting; each ranking is scoped to its selected season. Voters and anonymous visitors cannot access rankings. The admin Ranking tab refreshes every 30 seconds. Admin backups contain confidential raw data, so store them securely. Operators with privileged database access can observe transactions; this is not cryptographic anonymity. No application request bodies, passwords, codes or ballots are logged by the function.

## Tests

`deno test --no-lock --allow-env --allow-sys=umask tests/exports.test.ts` opens every generated XLSX inside a synthetic department ZIP, verifies row isolation and completeness, safe filenames, text codes and formula-prefix neutralization. The umask permission is required by ExcelJS dependencies on Linux. `deno check --no-lock supabase/functions/people-api/index.ts` checks the deployed entrypoint and its export helper. These checks also run in the Pages workflow.

`node --test tests/*.test.mjs` checks deployment paths, client boundaries and voting interactions. `tests/three-votes.sql` validates three-choice ballots, rejected duplicates/self votes, atomic writes, single-person turnout and repeat rejection inside a transaction that rolls back all fixtures. `python -m unittest test_server.py` checks the retained legacy server, which still uses the original one-choice flow. `tests/test_edge.py` exercises the deployed API with a dedicated season 2099 and four synthetic employee IDs; supply PEOPLE_TEST_PASSWORD through a secure environment. Run it only during maintenance; it opens a test season briefly. Afterwards remove that season, the four synthetic employees and the archive labeled __migration_test_archive through the trusted management connection, then repeat the full backup comparison.

## Rollback

Railway has no active deployment and is disconnected from GitHub. The service and original persistent volume are retained for recovery. To recover the legacy server, connect a branch at commit 39bf3ef2d50b7c98393a404f1a5055fcc8390688 and deploy with the existing volume and variables. If switching back after accepting votes on Supabase, export and reconcile those votes first; two independent writable databases must not both be used for the same season.

## Season restart and public turnout

After a voter signs in, turnout follows the season attached to their code, including test seasons. Anonymous visitors continue to see the main non-test season; supplying a year cannot switch this public summary. Admins may request a specific season, and the admin dashboard always filters participation and rankings by its selected year. `tests/season-turnout.sql` checks isolation with one three-choice ballot in a test year and zero votes in another year, rolling back every fixture.

The public entry page shows aggregate turnout for the current non-test season and refreshes every 30 seconds. No employee names, codes or candidate results are included. Admin Overview and Settings offer code revocation (preserves ballots), counter reset and full restart. Counter reset and restart use a confirmation dialog and send the required ПЕРЕЗАПУСК YEAR phrase to the server. Restart atomically saves a private season_restart snapshot, clears this season’s ballots/participation and voter sessions, and returns the season to draft. Issue new codes and open voting to start again. Other seasons, employees and Google Forms archives are unchanged. Recovery snapshots are included in admin JSON backups and supported by prepare-import.mjs --json.
