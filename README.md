# GoodHands Web Admin

The admin portal for teacher registration, login invitations, arrival approvals, classrooms and attendance reporting.

The foundation uses Next.js App Router, React, strict TypeScript, Tailwind CSS and accessible Radix primitives with shadcn-compatible UI components. **Authentication and live data are not implemented yet.** Current routes are a public foundation preview containing no school records or API operations. Do not add protected data until F1 session enforcement is complete.

## Local setup

Use Node 24 LTS (`nvm use`) and npm. Direct dependency versions are pinned in `package.json` and `package-lock.json`.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Development requires no backend to preview the shell. Use `localhost` consistently when authentication is added; loopback cookie/origin settings must match Go.

## Configuration

| Setting                    | Boundary    | Purpose                                                                     |
| -------------------------- | ----------- | --------------------------------------------------------------------------- |
| `GOODHANDS_API_BASE_URL`   | Server only | Go origin, without `/api/v1`, credentials, query or fragment                |
| `GOODHANDS_API_TIMEOUT_MS` | Server only | Request timeout, integer 100–30000 ms; default 7000                         |
| `GOODHANDS_ADMIN_ORIGIN`   | Server only | Exact browser origin matching Go `ADMIN_AUTH_ORIGIN`; no trailing slash     |
| `NEXT_PUBLIC_SCHOOL_TZ`    | Public      | IANA timezone matching Go `SCHOOL_TZ`; provisional default `Asia/Vientiane` |
| `NEXT_PUBLIC_SCHOOL_NAME`  | Public      | Display name; provisional default `GoodHands`                               |

Development and production scripts use Next.js’s supported Webpack bundler. Turbopack’s stylesheet worker could not bind its local port in the implementation environment; Webpack completed the production build.

English is the selected interface language. Public values are embedded during build; rebuild after changing them. The school timezone is provisional until confirmed. The supplied Good Hands Laos logo is served unchanged from `public/branding/good-hands-laos.jpg`; theme tokens use its blue/cyan palette with green, yellow and red accents. Invalid configuration fails with setting names rather than secret values. Production requires explicit Go and admin origins and an HTTPS admin origin. Trusted private HTTP transport to Go is permitted by the backend contract. No database credentials, passwords or API keys belong in frontend configuration.

`src/lib/server/env.ts` is the server-only entry point for runtime settings. The pure configuration parser supports validation and tests; it must not be imported by browser components. There is deliberately no generic proxy or upstream rewrite in this foundation.

## Routes

| Route                  | Current behavior                                       |
| ---------------------- | ------------------------------------------------------ |
| `/`                    | Redirects to `/admin`                                  |
| `/admin`               | Overview shell with clearly disconnected summary cards |
| `/admin/arrivals`      | Planned arrival approvals                              |
| `/admin/teachers`      | Planned teacher registry and invitations               |
| `/admin/classrooms`    | Planned classroom management                           |
| `/admin/reports/daily` | Planned daily reports/history/recovery                 |
| `/admin/settings`      | Read-only display settings and account setup state     |

Navigation supports keyboard use, a skip link, active page indication and a mobile dialog with focus management. Shared primitives live in `src/components/ui`; feature implementations should live in `src/features` as they are added. Root/global styles provide editable GoodHands color tokens. Fonts are local system fonts; builds make no font service requests.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run format:check
```

Production builds validate deployment configuration. For an isolated build without school data:

```bash
GOODHANDS_API_BASE_URL=http://127.0.0.1:8080 GOODHANDS_ADMIN_ORIGIN=https://admin.example.test npm run build
```

For real delivery set these to the actual private Go origin and public HTTPS admin origin, then run `npm run build` and `npm start`. Keep Go private and match its schema-11 contracts. Hosting, cookie relay and deployment browser acceptance are subsequent milestones.

Browser verification:

```bash
npx playwright install chromium
npm run test:e2e
```

Alternatively point `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to an installed Chromium-compatible browser. Tests launch a production build at http://127.0.0.1:3100, use isolated browser contexts and never contact the Go API. Use `npm run build` with the example environment first. These foundation tests verify navigation, mobile menu/keyboard focus, accessibility and absence of backend calls; they do not establish authenticated release acceptance.

See [PLAN.md](PLAN.md) for milestones and [docs](docs/) for backend contracts. Next work: secure admin authentication and allowlisted gateway (F1).
