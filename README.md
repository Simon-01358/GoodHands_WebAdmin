# GoodHands Web Admin

Admin portal for teacher registration, invitations, arrival approvals, classrooms and attendance reports. F0–F5 are implemented: foundation, authentication, teacher onboarding, dashboard/arrival approvals, classroom management, class recovery and attendance reports. F6 local release checks and Render deployment preparation are in progress; deployed and cross-portal acceptance remain open.

## Local setup

Use Node 24 LTS (`nvm use`) and npm:

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open **http://localhost:3000/admin/login**. Use the same hostname consistently; backend Origin and frontend Origin must match exactly. The Go API must be running on http://127.0.0.1:8080 with schema 11 and runtime grants ready. No database connection or migration runs from this frontend.

Backend local auth settings:

```dotenv
ADMIN_AUTH_ORIGIN=http://localhost:3000
ADMIN_AUTH_COOKIE_SECURE=false
ADMIN_AUTH_LOGIN_SINGLE_REPLICA=true
SCHOOL_TZ=Asia/Vientiane
```

Use an existing admin account. If none exists, run `go run ./cmd/dbtool admin create --email YOUR_EMAIL` from the backend repository and enter a password at the hidden prompts. Forgotten passwords use the backend operator reset process. Never put credentials into this repository or command arguments.

## Configuration

| Setting                    | Boundary | Purpose                                                                 |
| -------------------------- | -------- | ----------------------------------------------------------------------- |
| `GOODHANDS_API_BASE_URL`   | Server   | Go origin without `/api/v1`, credentials, query or fragment             |
| `GOODHANDS_API_TIMEOUT_MS` | Server   | Integer 100–30000 ms; default 7000                                      |
| `GOODHANDS_ADMIN_ORIGIN`   | Server   | Exact browser origin matching Go `ADMIN_AUTH_ORIGIN`; no trailing slash |
| `NEXT_PUBLIC_SCHOOL_TZ`    | Public   | School timezone, selected as `Asia/Vientiane`; must match Go            |
| `NEXT_PUBLIC_SCHOOL_NAME`  | Public   | Display name, default `GoodHands`                                       |

English and the supplied Good Hands Laos logo/blue-cyan theme are selected. The original logo is preserved in `public/branding/good-hands-laos.jpg`. Public configuration is embedded during build; rebuild after changes.

The cookie mode is derived from the configured admin origin: HTTPS uses `__Host-goodhands_admin`; loopback HTTP development uses `goodhands_admin_dev`. Production requires explicit origins and HTTPS. Server-only Go settings must never receive a `NEXT_PUBLIC_` prefix. No API key belongs in the frontend configuration.

## Authentication and routes

- `/admin/api/health`: sanitized, no-store Go readiness probe for hosting health checks.
- `/admin/login`: admin email/password login and operator recovery instructions.
- `/admin` and every child: Go session validation before rendering; a browser boundary rechecks on navigation/focus and clears private UI on expiry.
- `/admin/settings`: identity, password change with confirmation; global Sign out control in the header.
- `/admin/password`: dedicated password change page.
- `/admin/teachers`: paginated registry with all/active filters and Previous/Next navigation.
- `/admin/teachers/new`: registration with optional surname, DOB, contact email and phone. Saving a profile does not issue an invitation.
- `/admin/teachers/[id]`: profile display, confirmed activation/deactivation, login status and issue/replace invitation. Existing credentials use operator recovery.
- `/admin`: date-filtered live summary of the currently active roster, pending/confirmed arrivals, open/stale classes and backend teaching-minute totals.
- `/admin/arrivals`: school-date/status queue, teacher identification, physical-verification confirmation and rejection with a required reason.
- `/admin/classrooms`, `/admin/classrooms/new`, `/admin/classrooms/[id]`: all/active/inactive filters, bounded pagination, create/edit, activity confirmation and guarded deletion.
- `/admin/teachers/[id]/recovery`: bounded recorded-history lookup for active/inactive teachers, including prior-day open classes; also linked from teacher profiles.
- `/admin/reports/daily`: school-date attendance table for the currently active roster, with mobile cards, backend totals and open/stale indicators.
- `/admin/teachers/[id]/history`: date-bounded, paginated recorded attendance days, available for active and inactive teachers and linked from profiles and daily reports.
- Open classes on the dashboard and report/history rows link to explicit admin recovery.

Teacher history also offers a full-period teaching-time summary: apply a date
range, select **Load period summary**, and enter an hourly rate and currency to
estimate pay from completed backend minutes. The summary appears at the end of
the page and lists every class, its subject,
subject totals and taught hours. It includes inactive teachers and flags open
classes. Rates are not saved. Deploy the new backend report endpoint first;
see the contract in
[the teacher reporting plan](docs/TEACHER_REPORTING_PLAN.md).

The auth gateway exposes only `/admin/api/backend/v1/auth/{login,me,logout,password}`. The gateway enforces exact methods, no query parameters, a streaming 4 KiB body limit, JSON field allowlists, Origin, mutation CSRF and session validation. Shared API keys and Authorization headers are rejected. Only the dedicated admin cookie is relayed; unrelated/teacher cookies are excluded, duplicate or wrong-mode admin cookies fail closed. Cookie relay validates names, host-only scope, Path, HttpOnly, Secure, SameSite, expiry and Max-Age. Protected responses use no-store, upstream redirects are rejected, and errors never log credential material.

Go owns accounts, expiry and revocation. CSRF lives only in transient browser memory, retrieved through `me`. Password changes revoke all account sessions and return to login. Failed password/CSRF/network requests preserve valid cookies. Logout revokes the Go session before clearing the cookie. Browser navigation after logout/password change performs a full reload to clear private client state. The default browser idle guard is 30 minutes; no background heartbeat keeps sessions alive. Go still independently authorizes every request.

The browser gateway is under `/admin/api/backend/v1`; it additionally allows GET/POST `/admin/api/backend/v1/teachers`, GET/PATCH `/admin/api/backend/v1/teachers/{id}`, GET `/admin/api/backend/v1/admin/teachers/{id}/login-status` and POST `/admin/api/backend/v1/admin/teachers/{id}/invitations`. UUIDs, list queries, request fields and response DTOs are validated. Mutations require exact Origin, an individual admin session and CSRF; Go independently authorizes the operation. Unknown methods, fields, duplicate JSON fields and query parameters are rejected.

Invitations use a separate confirmed login email and the setup URL returned by Go. No automatic email is sent. A link appears once in transient dialog state and is cleared on close, navigation or logout. Replacing a pending invitation requires confirmation and invalidates the previous link. The profile remains saved if invitation issuance fails. Teacher profile edit/delete, global search and inactive-only filtering are unavailable; no totals are invented for pagination.

The attendance gateway allows GET `/admin/api/backend/v1/attendance/daily`, GET `/admin/api/backend/v1/admin/arrivals` and POST `/admin/api/backend/v1/admin/arrivals/{id}/{confirm,reject}`. Queue filters are only `date` and `status=pending|confirmed|rejected`; daily reports accept only `date`. Confirmation is bodyless; rejection accepts only `{reason}`. Client actors, timestamps and teacher identity overrides are not forwarded.

Dashboard and queue refresh every 15 seconds while visible and online, plus manual/focus/reconnect refresh. Teacher names resolve by UUID with at most four parallel profile requests and a private page-scoped cache; missing names are explicit and confirmation is disabled until identity can be loaded. Physical verification requires a checkbox; rejection requires 1–1000 trimmed Unicode characters. Conflicts and uncertain results trigger safe reads, with no automatic mutation replay. Offline/read-error states pause decisions. Today-following views update at the school-day boundary; an explicit selected date stays fixed. Successful decisions invalidate page data and notify other open attendance views through a generic refresh notification containing no personal data. Daily reports and teacher history use the same visible/online refresh behavior, preserve the last snapshot on read errors and expose manual retry.

Classroom CRUD uses `/admin/api/backend/v1/admin/classrooms` and `/{id}`: GET/POST collection, GET/PATCH/DELETE item. Names can be cleared with a blank string; omitted PATCH fields are preserved. Deletion requires confirmation and handles 204 without JSON parsing. `CLASSROOM_IN_USE` offers deactivation and never deletes historical classes.

Recovery uses GET `/admin/api/backend/v1/attendance/teachers/{id}?from=...&to=...&limit=...&offset=...` and POST `/admin/api/backend/v1/admin/sessions/{id}/end` with only `{reason}`. Date ranges are required and limited to 366 inclusive days. The UI obtains class IDs from report/history rows and requires a closure reason. Go chooses the current end time and audited admin actor; no reactivation, backdating, departure or automatic closure is exposed. Recovery results display the class's historical `room` snapshot, not the current classroom code. Conflicts/uncertain results refetch records without replaying a write. Offline actions are paused.

Daily reports are unpaginated and show the currently active roster even for past dates. History defaults to the last 31 school-calendar days, requires both date bounds when filters are supplied, and accepts at most 366 inclusive days. It lists only recorded arrival days in ascending order; missing days are not inferred as absent. Previous/Next pagination uses returned page length without inventing a total. Timestamps use the configured school timezone and date-only values remain unchanged. Class counts include open classes; completed minutes use Go totals without a running timer. No departure or attendance-correction controls are exposed.

Additional business endpoints must be explicitly added with their DTO/query validation and independent Go authorization. There is no generic upstream proxy or teacher activation endpoint in this repository.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run format:check
GOODHANDS_API_BASE_URL=http://127.0.0.1:8080 GOODHANDS_ADMIN_ORIGIN=https://admin.example.test npm run build
```

Dev/build use Next.js’s supported Webpack option. All direct dependencies and the npm lockfile are pinned. CI targets Node 24; remote CI execution is recorded separately from local checks.

Browser verification:

```bash
npx playwright install chromium
npm run test:e2e
# After a configured production build; also requires OpenSSL:
npm run test:production
# Credential-free GET probes against the actual local Go service:
npm run verify:backend
```

Or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to a local Chromium-compatible executable. Browser checks use an isolated synthetic auth service on port 3101 and a frontend on port 3100 with output in `.next-e2e`; they do not change your database or interrupt port 3000. Credentials in these test fixtures are synthetic and accepted only by that test service. The fixture is never part of Next.js routes.

Production needs a Node host/container, HTTPS admin origin and trusted private/HTTPS Go transport. Configure the final origins on both services, build and run `npm start`. The owner selected Render and `goodhands.raphael.click`. The admin app uses Next.js `basePath: "/admin"`; the shared routing layer must preserve this prefix and the `/admin/_next/*` assets. The prepared [Render Blueprint](render.yaml) needs the deployed Go API URL; the backend/database are currently local only. Follow the [deployment and F6 acceptance runbook](docs/DEPLOYMENT.md) for backend-first deployment, DNS/TLS, shared-origin teacher routing and rollback. No deployment or DNS change has been performed. See [PLAN.md](PLAN.md) for actual verification results.

## Interface language

Use the language selector at the top of the portal to choose English or ພາສາລາວ. English is the default. The goodhands_language cookie saves the choice for one year and shares it between /admin and /teacher when both use the same host. Unknown preferences fall back to English. UI translations are in src/lib/i18n/lo.json. Record names and API enum values retain their stored values. Dates display in the school timezone.
