# GoodHands admin frontend

Read `PLAN.md` and the contracts in `docs/` before changing a feature. This repository delivers the admin portal; teacher activation/login/attendance belong to the separate teacher frontend.

- Use Next.js App Router, strict TypeScript and feature modules. Keep backend settings and credential handling in server-only modules.
- F1 admin auth is implemented. Use `requireAdmin()` at server page/data boundaries and preserve the browser session boundary. Business APIs must independently validate the Go session; do not rely only on layout checks.
- Browser calls must use an allowlisted same-origin gateway. Never expose or attach an admin API key, forward arbitrary cookies, or add a key fallback after session failure.
- Follow exact Origin, CSRF and role-cookie contracts. Do not persist bearer/CSRF tokens or invitation setup URLs in browser storage, logs or analytics.
- Go remains authoritative for permissions, timestamps and attendance totals. No direct database access or migrations in frontend startup.
- Preserve accessibility: labels, semantic headings, keyboard navigation, dialog focus and reduced-motion support.
- Use `npm run lint`, `npm run typecheck`, `npm test` and a configured production build for relevant changes. Run `npm run test:e2e` for navigation/responsive browser changes. Record actual results in `PLAN.md`.
- Pin direct dependencies and commit the lockfile. Use Node 24 LTS (`.nvmrc`). Consult the installed Next.js documentation or official versioned docs for framework behavior.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

Language support requested 2026-12-30. English and Lao are supported interface languages. Use the i18n translator for UI copy, keep stored names and API enum values intact, and preserve the shared goodhands_language preference cookie.
