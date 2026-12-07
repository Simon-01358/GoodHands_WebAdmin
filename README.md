# GoodHands Web Admin

Admin portal for teacher registration, invitations, arrival approvals, classrooms and attendance reports. F0 foundation, F1 authentication and F2 teacher registry/onboarding are implemented. Arrivals, classrooms and reports remain planned for F3–F5.

## Local setup

Use Node 24 LTS (`nvm use`) and npm:

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open **http://localhost:3000/login**. Use the same hostname consistently; backend Origin and frontend Origin must match exactly. The Go API must be running on http://127.0.0.1:8080 with schema 11 and runtime grants ready. No database connection or migration runs from this frontend.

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

- `/login`: admin email/password login and operator recovery instructions.
- `/admin` and every child: Go session validation before rendering; a browser boundary rechecks on navigation/focus and clears private UI on expiry.
- `/admin/settings`: identity, password change with confirmation; global Sign out control in the header.
- `/admin/password`: dedicated password change page.
- `/admin/teachers`: paginated registry with all/active filters and Previous/Next navigation.
- `/admin/teachers/new`: registration with optional surname, DOB, contact email and phone. Saving a profile does not issue an invitation.
- `/admin/teachers/[id]`: profile display, confirmed activation/deactivation, login status and issue/replace invitation. Existing credentials use operator recovery.
- Arrivals, classroom and reporting routes currently display planned features after login.

Browser calls use only `/api/backend/v1/auth/{login,me,logout,password}`. The gateway enforces exact methods, no query parameters, a streaming 4 KiB body limit, JSON field allowlists, Origin, mutation CSRF and session validation. Shared API keys and Authorization headers are rejected. Only the dedicated admin cookie is relayed; unrelated/teacher cookies are excluded, duplicate or wrong-mode admin cookies fail closed. Cookie relay validates names, host-only scope, Path, HttpOnly, Secure, SameSite, expiry and Max-Age. Protected responses use no-store, upstream redirects are rejected, and errors never log credential material.

Go owns accounts, expiry and revocation. CSRF lives only in transient browser memory, retrieved through `me`. Password changes revoke all account sessions and return to login. Failed password/CSRF/network requests preserve valid cookies. Logout revokes the Go session before clearing the cookie. Browser navigation after logout/password change performs a full reload to clear private client state. The default browser idle guard is 30 minutes; no background heartbeat keeps sessions alive. Go still independently authorizes every request.

The teacher gateway additionally allows GET/POST `/api/backend/v1/teachers`, GET/PATCH `/api/backend/v1/teachers/{id}`, GET `/api/backend/v1/admin/teachers/{id}/login-status` and POST `/api/backend/v1/admin/teachers/{id}/invitations`. UUIDs, list queries, request fields and response DTOs are validated. Mutations require exact Origin, an individual admin session and CSRF; Go independently authorizes the operation. Unknown methods, fields, duplicate JSON fields and query parameters are rejected.

Invitations use a separate confirmed login email and the setup URL returned by Go. No automatic email is sent. A link appears once in transient dialog state and is cleared on close, navigation or logout. Replacing a pending invitation requires confirmation and invalidates the previous link. The profile remains saved if invitation issuance fails. Teacher profile edit/delete, global search and inactive-only filtering are unavailable; no totals are invented for pagination.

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
```

Or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to a local Chromium-compatible executable. Browser checks use an isolated synthetic auth service on port 3101 and a frontend on port 3100 with output in `.next-e2e`; they do not change your database or interrupt port 3000. Credentials in these test fixtures are synthetic and accepted only by that test service. The fixture is never part of Next.js routes.

Production needs a Node host/container, HTTPS admin origin and trusted private/HTTPS Go transport. Configure the final origins on both services, build and run `npm start`. Production hosting, deployed cookie acceptance and cross-portal release checks remain F6. See [PLAN.md](PLAN.md) and [backend contracts](docs/).
