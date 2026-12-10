<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Repository organization (keep it this way)

Every change, on every branch, must leave the repo in this shape. If a change needs a new place for something, add it here in the same commit.

## Where code lives

| Path | What goes there |
|---|---|
| `app/` | Routes only. Pages import components; they do not hold large UI. |
| `components/landing/` | Sections used only by the landing page (`/`) |
| `components/site/` | Marketing chrome shared by public pages (`Navbar`, `Footer`, the 404 page `NotFound`) |
| `components/gradleap/` | Auth and sign-up flow, plus the global background |
| `components/dashboard/` | Signed-in dashboard UI |
| `components/events/`, `components/scan/` | Event and QR scan flows |
| `components/legal/` | Privacy Policy and Terms pages and their shared layout |
| `components/admin/` | Owner pages under `/admin` (owner dashboard, college domain approvals), only for the emails in `ADMIN_EMAILS` |
| `components/ui/` | Generic building blocks (buttons, cards, meters, sections) |
| `components/anim/` | Reusable motion helpers |
| `components/` (root) | App-wide pieces only: `Logo.tsx`, `Providers.tsx`. `PricingSection.tsx` moves to `components/pricing/` when pricing work starts. |
| `lib/` | Client-side data access (`lib/db.ts`), auth (`lib/auth.ts`), utilities |
| `lib/server/` | Server-only code for the API routes (auth, rpc, SQL, files, mail, rate limits, sign-up email rules) |
| `db/` | Postgres schema (`db/schema.sql`) |
| `scripts/` | Project scripts run through `npm run` (`e2e-api.mjs` is the end-to-end API test, `npm run test:e2e`; `load-test.mjs` is the event-day load and security test, `npm run test:load`; both localhost and a test database from `.dev.vars` only) |
| `tests/unit/` | Unit tests for plain logic, run with `npm test` (Node's built-in test runner, no extra dependency) |
| `docs/checklists/` | Live launch checklists, one file per area |
| `docs/brand/` | Sources for the share images and icons in `app/` |
| `launch-board/` | Launch board generated from `docs/checklists/` by `launch-board/generate.mjs`. Edit `generate.mjs` or `template.html`, never the generated files |
| `.github/workflows/` | GitHub Actions. `launch-board.yml` rebuilds `launch-board/` on `main`; `deploy.yml` deploys `main` to the `gradlink` Worker |

Rules:
- A component used by one area goes in that area's folder. Move it to `components/ui/` only once a second area uses it.
- No new loose files directly under `components/`. Pick or create a folder.
- Delete dead code in the same change that makes it dead. Do not leave unused files behind.

## Branches

- `main` is the source of truth. Work happens on a branch and reaches `main` through a pull request.
- One topic per branch (for example landing redesign, pricing fixes, a backend migration). Do not mix unrelated work.
- Before starting, fetch and branch from the latest `main`. Before opening a PR, merge the latest `main` in.
- A branch that changes folder layout must update the table above in the same PR.
- After a PR merges, start follow-up work from a fresh `main`, never on top of the merged branch.

## Checklists

- `docs/checklists/<area>.md` tracks what is left before launch. Fixing an item ticks it in the same commit, naming that commit by its title (a hash is not known until after committing).
- Keep file paths in checklists current when files move.
- No em dashes in docs or visible copy.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
