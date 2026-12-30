# Goodhands frontend guide and implementation plan

Updated for this admin repository: **2026-12-08**. Backend M7/M10/M13 and M14 onboarding acceptance are documented as complete. F0–F5 local implementation is complete; final integration and deployed release acceptance remain F6. [Teacher onboarding plan](docs/TEACHER_ONBOARDING_PLAN.md).

Status: **F0–F5 complete; F6 local verification and Render preparation complete, cross-portal/CI/deployed acceptance pending**
Backend reviewed: **2026-11-24** · Auth contract finalized: **2026-11-14**
Target: this repository delivers the **admin web portal**. Teacher activation, login and personal-phone attendance belong to the separate teacher portal. The shared API descriptions below retain teacher behavior as integration context.

This document is a handoff for the frontend repository. Backend M0–M5 are complete; backend M7.2 storage, M7.3 operator CLI and M7.4 session services are implemented; M7.5 auth HTTP endpoints are available; M7.6 enables business-route session authorization; M7.7 regression coverage and M7.8 backend release acceptance are complete. The frontend milestones below are new work; unchecked boxes do not describe missing backend MVP work. Copy this document into the new repository as its initial `PLAN.md`, then maintain it there. Do not copy private backend `.env` files.

## Personal-phone scope update — 2026-11-18

The requested teacher journey is now login with personal email/password → request
arrival → wait for WebAdmin approval → start/end classes on a personal phone.
**Backend M10 teacher authentication, owned attendance/current-state recovery and admin recovery closure are implemented and release accepted (M10.6).** Read [TEACHER_ACCESS_PLAN.md](docs/TEACHER_ACCESS_PLAN.md)
for the implemented API/DTOs, ownership, cookies, recovery, account provisioning and
legacy-route gating. The existing API reference in §6 describes the current
backend and must not be used as an unauthenticated phone gateway.

Admin and teacher integration can proceed against implemented M7/M10. Frontend
F0/F1 local implementation is complete; deployed phone release requires F6 browser/cookie-relay acceptance. The user selected operator CLI account provisioning and any-network attendance
with admin physical verification; M10.1 finalized the technical contract on 2026-11-24; see teacher contract §9.
Copy all three handoff documents; see §11 for paths.

## 1. What exists today

The backend is Go 1.26.5, Echo, PostgreSQL and goose migrations through schema
version 11. Composition follows `cmd/server → HTTP delivery → usecases → repository
interfaces → PostgreSQL implementations`. PostgreSQL owns transactional transitions,
constraints and atomic arrival audit writes. Server timestamps and `SCHOOL_TZ`
determine attendance dates.

Reviewed sources: `internal/delivery/http/route/`, `handler/`, `request/`, `response/`, `middleware/admin_key.go`, `internal/usecase/{attendance,session,report,validation}.go`, `pkg/{response,pagination}`, PostgreSQL repositories, `config/`, and `PLAN.md`. These paths refer to the backend repository, not the future frontend tree.

Existing acceptance evidence: isolated PostgreSQL 16 tests and user-run Docker/PostgreSQL 17 acceptance; schema v7, restricted runtime role, recreated app readiness 200 and 38 smoke checks passed. Remote CI execution has not been established. M7.8 additionally passed on a fresh disposable native PostgreSQL 17.6 stack on 2026-11-17: schema 8, restricted-runtime session HTTP/race tests, operator CLI, 38 API-key smoke checks and readiness rollback/recovery. M10.6 additionally passed schema-9 migration/runtime/full race, operator CLI, 32 phone/38 legacy smoke checks and live readiness recovery on disposable native PG17.6 on 2026-11-24. See [AUTH_TESTING.md](AUTH_TESTING.md); current Docker auth, remote CI and frontend browser acceptance are not claimed.

### Capabilities and limitations discovered

| Available | Consequence for the frontend |
|---|---|
| Teacher create/list/detail and active-state update | Build registry and activate/deactivate controls; profile editing and deletion are unavailable. |
| Arrival request, status and admin decisions | Pending/confirmed/rejected screens and confirmation queue are supported. |
| Teaching session start/end | Preserve the returned session ID to end the session. |
| Physical-classroom registry and teacher active-room list | Admins manage code/name/activity; teachers select a returned classroom UUID from a dropdown. Session `room` is a historical code snapshot. |
| Daily report and teacher history | Dashboard and history tables are supported. |
| Admin sessions and shared API-key compatibility | M7.5 supplies login/logout/me/password endpoints and operator-provisioned accounts; M7.6 enables business-route session authorization and individual decision actors. |
| Optional legacy kiosk attendance actions | Disabled by default; explicit restricted kiosk opt-in only. Phone mode uses teacher sessions and owned attendance. |
| Teacher-owned current-state recovery | GET `/api/v1/teacher/attendance/current` returns today's arrival and any open class, including a prior-day class. Refetch after login, refresh, focus and mutations. |
| Arrival UUID returned on request/current | Use owned current-state GET for recovery. Arrival POST re-requests a rejected arrival as pending; do not use POST for polling. |
| Paginated teacher/history arrays | No total count, cursor, search endpoint or pagination envelope exists. |
| Arrival and privileged class-closure audit rows | No audit-read API. Admin decisions/CLOSE record `admin:<uuid>` or `admin-api-key`; teacher arrival events use `teacher:<uuid>`. Normal class START/END audit writers remain deferred. |
| No CORS middleware in current router | Prefer browser → same-origin Next.js endpoints → Go. Direct cross-origin browser access needs an explicit backend CORS change. |

## 2. Scope and user journeys

The current delivery scope is the admin portal. The original shared architecture below describes both roles; implement the teacher journey in the separate teacher frontend:

- **Teacher on personal phone (requires M10):** log in with personal email/password, see their own current state, request arrival, wait for approval, start/end classes and recover after reload. Identity is derived from the session; attendance forms do not accept another employee code. Optional supervised kiosk behavior uses a separate restricted deployment.
- **Admin:** sign in, view arrival queue, confirm/reject, register teachers,
  manage physical classrooms, activate/deactivate teachers, inspect daily
  attendance and teacher history, sign out.

First complete teacher day: request arrival → pending → admin confirms → start class → end class → report updates. A teacher may have multiple completed classes per day, with at most one open class at a time.

Teachers do not type an arrival time. Show server-returned times. Personal pages show only the authenticated teacher; logout clears private UI state. If a kiosk is deployed separately, reset its state between users.

Not included in the first frontend release: payroll, schedules, public signup, profile editing, deletion, attendance corrections, auto-closing sessions, offline submissions, bulk import, audit browsing, or multiple campuses. Teacher passwords and current-state recovery are implemented through M10.5; M7.6 already supports individual admin arrival-decision actors.

## 3. Recommended technology stack

These are proposed choices, not dependencies installed in this backend. At frontend bootstrap, select compatible stable releases, record exact versions in the lockfile and pin a supported Node.js release compatible with Next.js. Avoid copying speculative version numbers from this document.

| Layer | Recommendation | Purpose |
|---|---|---|
| Application | Next.js App Router + React + TypeScript strict mode | Screens, routing, server-rendered admin reads and server endpoints. |
| Runtime/package manager | Supported Node.js LTS + npm with committed `package-lock.json` | Repeatable local and CI installs with `npm ci`. |
| Styling | Tailwind CSS + shadcn/ui | Responsive layout and reusable form/dialog/table primitives; verify keyboard behavior. |
| Forms | React Hook Form + Zod | Form state and validation at browser and server boundaries. Go remains authoritative. |
| HTTP | Native `fetch`, small typed server API client | Timeout handling, consistent errors and server-only credential injection. |
| State | URL query parameters + local component state | Dates, filters and pagination stay shareable; avoid global state initially. |
| Authentication | Go-managed admin accounts + opaque PostgreSQL sessions; HttpOnly cookie relayed by Next.js | Email/password login, revocation and authorization in Go. No OIDC provider required for this release. |
| Dates | Native `Intl.DateTimeFormat` with explicit school timezone | Avoid browser timezone changing the meaning of a school date. |
| Checks | TypeScript, ESLint, Vitest + React Testing Library, Playwright | Boundary/unit/component and browser workflow coverage. |
| Delivery | Node-capable host/container, HTTPS reverse proxy | Server endpoints need a runtime; a static-only export cannot implement this architecture. |

Use Server Components for initial protected reads and Client Components for interactive forms and polling. Add a query-cache library only if measured interaction complexity justifies it. Keep all attendance business rules and SQL access in Go.

Official references supporting these choices:

- [Next.js App Router](https://nextjs.org/docs/app/getting-started) and [installation](https://nextjs.org/docs/app/getting-started/installation).
- [Next.js backend-for-frontend pattern](https://nextjs.org/docs/app/guides/backend-for-frontend): server endpoints can call the Go service; they are public endpoints that require access checks.
- [Next.js authentication guide](https://nextjs.org/docs/app/guides/authentication): enforce authorization near data access, including each server action/handler.
- [shadcn/ui](https://ui.shadcn.com/docs/installation), [Zod](https://zod.dev/), [React Hook Form](https://react-hook-form.com/guides), [Vitest](https://vitest.dev/guide/), [Playwright](https://playwright.dev/docs/intro).

## 4. Selected architecture: Go admin accounts and sessions

**Auth HTTP and business-route session authorization implemented (M7.5–M7.6).** The selected first-release login uses admin email/password accounts owned by Go. Backend M7.1 finalized the planned protocol; M7.2 adds storage only; M7.5 auth endpoints are implemented; M7.6 implements business-route authorization. The earlier proposed OIDC-provider model is superseded. See [the detailed admin authentication plan](docs/ADMIN_AUTH_PLAN.md) for implemented auth storage/API/cookies/CSRF/provisioning and release evidence. Copy that companion document to the frontend repository alongside this guide.

```text
Teacher phone + teacher cookie ─────┐
                                   ├─ HTTPS → Next.js same-origin gateway → Go API → PostgreSQL
Admin browser + HttpOnly cookie ────┘           │                          │
                                               └─ Login UI/cookie relay    └─ Accounts, hashes,
                                                                            sessions, authorization
```

### Admin request flow after backend M7

1. Admin submits email/password to a Next.js server endpoint. It validates Origin/body limits and forwards credentials to Go over trusted transport. Passwords are never persisted by Next.js.
2. Go verifies the account/password, creates an opaque revocable session and sets a protected HttpOnly cookie. Next.js relays only the agreed session cookie to the browser.
3. Browser requests remain same-origin. Next.js explicitly forwards that request's dedicated cookie to Go; Go independently verifies session expiry, revocation and admin activity for every protected data call.
4. Server-rendered admin pages use the implemented `/auth/me` response to guard rendering; handler/data calls also enforce authorization. A hidden link or page redirect alone is insufficient.
5. Mutations carry the agreed session-bound CSRF token, with Origin checks at the gateway. Logout/password change revoke sessions and relay cookie deletion. A session 401 clears private UI state and redirects to login.

Do not build a second frontend password database or rely on a separate Next.js-only identity to bypass Go sessions. Use maintained primitives and the finalized backend cookie contract. No bearer session tokens in local/session storage, response JSON, logs or client bundles. CSRF proof is separate from the HttpOnly bearer cookie.

### Existing API key during transition

Go protected routes now accept validated admin sessions or controlled X-Admin-Key access. Session-authenticated decisions have server-derived individual actors. Keep API-key compatibility for controlled internal scripts; do not add it to frontend user requests or use it as a fallback after session failure. Frontend admin integration can use completed M7 now; teacher APIs through M10 are also implemented. UI mocks must not become a publicly accessible privileged proxy.

### Next.js endpoint policy

Proposed frontend paths use `/api/backend/v1/...`. Auth login/me/logout/password are explicit mappings to the Go auth API in the companion plan; these Go auth endpoints are implemented in M7.5.

- Use an explicit method/path allowlist. For phone mode, map only implemented M10 teacher self-service endpoints; never forward legacy public kiosk paths. Teacher registry, admin-arrival and report mappings require admin sessions. Keep optional kiosk deployments separately restricted.
- Validate JSON, queries and UUIDs; forward only the dedicated cookie for the requested role and its CSRF header. Do not forward arbitrary cookies, browser API keys, actor headers or user-controlled upstream hosts.
- Relay only the known auth Set-Cookie headers with correct host-only scope, security flags and deletion semantics. Implement cookie forwarding explicitly for both Route Handlers and Server Components; server fetch does not inherit browser cookies automatically.
- Check Origin/CSRF and preserve structured upstream errors. Restrict direct Go access and configure trusted proxies/origins; reject forged forwarding headers.
- Apply login/attendance rate and request-size limits. Teacher email/password login requires M10; employee code alone is never identity verification. Follow the confirmed school network policy.
- Use no-store for protected/attendance data and auth responses. Refetch authorized state after mutations; never share personal data through shared caches.

## 5. Frontend routes and repository layout

Teacher routes and directories below are reference context for the separate teacher portal, not this admin build. Add `/admin/classrooms`, `/admin/classrooms/new`, `/admin/classrooms/[id]` and `/admin/password` to the admin routes. Teacher detail includes login status and invitation issuance; no separate teacher activation page is hosted here.

| Browser route (proposed) | Screen |
|---|---|
| `/` | Entry point to teacher or admin login |
| `/teacher/login` | M10 personal-email/password login |
| `/teacher` | M10 current arrival, approval status and open-class/start/end controls |
| `/teacher/password` | M10 password change and return to login |
| `/admin/login` | Admin login |
| `/admin` | Dashboard with school date and summary |
| `/admin/arrivals` | Pending queue, status/date filter, confirm/reject dialog |
| `/admin/teachers` | Paginated teacher registry |
| `/admin/teachers/new` | Register teacher |
| `/admin/teachers/[id]` | Profile display, active toggle and history link |
| `/admin/reports/daily` | Daily attendance table |
| `/admin/teachers/[id]/history` | Required date range, paginated recorded-day history |

```text
src/
  app/
    teacher/login/page.tsx
    teacher/page.tsx
    teacher/password/page.tsx
    (auth)/login/page.tsx
    admin/                         # pages/layout; server authorization required
    api/backend/v1/                # allowlisted route handlers
  components/ui/                   # shared accessible primitives
  features/{teachers,arrivals,sessions,reports}/
    components/
    schemas.ts
  lib/
    server/{env,auth,goodhands-client}.ts
    api/{types,errors}.ts
    dates.ts
    browser-api.ts                 # same-origin fetch; contains no admin key
  tests/
    unit/
    components/
e2e/
docs/
AGENTS.md
PLAN.md
README.md
.env.example
```

Route groups do not change URLs or enforce authentication. Prefer feature modules and a central server API client over fetch calls scattered throughout UI components.

## 6. Existing Go API reference

Development origin: `http://localhost:8080`. API prefix: `/api/v1`. Paths below include that prefix. In Compose, Next.js server must use the actual Go service hostname on a shared network rather than `localhost`. Every JSON request uses `Content-Type: application/json`.

**Admin** means a Go-validated session cookie, or X-Admin-Key for controlled scripts. The frontend must forward the dedicated cookie, Origin and mutation CSRF proof; it must never add a shared-key fallback. Mixed credentials return 400 before validation. **Public** means Go does not require the key, not that unrestricted internet deployment is approved. The companion ADMIN_AUTH_PLAN.md describes the implemented auth endpoints; they are not part of this existing-route table.

| Method | Go path | Access | Request/query | Success response |
|---|---|---|---|---|
| GET | `/live` | Public | None | 200 `{status:"ok"}` |
| GET | `/ready` | Public | None | 200 `{status:"ready"}`; 503 `{status:"not_ready"}` |
| GET | `/health` | Public | None | 200 `{status:"ok",database:"up"}`; 503 `{status:"degraded",database:"down"}` |
| POST | `/api/v1/teachers` | Admin | CreateTeacher body | 201 Teacher |
| GET | `/api/v1/teachers` | Admin | `active`, `limit`, `offset` | 200 Teacher[] |
| GET | `/api/v1/teachers/{id}` | Admin | Teacher UUID | 200 Teacher |
| PATCH | `/api/v1/teachers/{id}` | Admin | `{ "active": false }` or true | 200 Teacher |
| POST | `/api/v1/admin/classrooms` | Admin | `{code,name?}` | 201 Classroom |
| GET | `/api/v1/admin/classrooms` | Admin | `active=true|false|all`, `limit`, `offset` | 200 Classroom[] |
| GET | `/api/v1/admin/classrooms/{id}` | Admin | None | 200 Classroom |
| PATCH | `/api/v1/admin/classrooms/{id}` | Admin | Any of `{code,name,active}` | 200 Classroom |
| DELETE | `/api/v1/admin/classrooms/{id}` | Admin | None; unused rooms only | 204 empty; 409 CLASSROOM_IN_USE if referenced |
| GET | `/api/v1/teacher/classrooms` | Teacher | None; active rooms only | 200 Classroom[] |
| POST | `/api/v1/attendance/arrivals` | Legacy kiosk opt-in | `{ "employee_code": "T-001" }` | 200 Arrival, including initial creation |
| GET | `/api/v1/attendance/arrivals/{id}` | Legacy kiosk opt-in | Arrival UUID | 200 Arrival |
| GET | `/api/v1/admin/arrivals` | Admin | `date`, `status` | 200 Arrival[] |
| POST | `/api/v1/admin/arrivals/{id}/confirm` | Admin | No body | 200 Arrival |
| POST | `/api/v1/admin/arrivals/{id}/reject` | Admin | `{ "reason": "Please check in at the office" }` | 200 Arrival |
| POST | `/api/v1/attendance/sessions` | Legacy kiosk opt-in | StartSession body | 201 ClassSession |
| POST | `/api/v1/attendance/sessions/{id}/end` | Legacy kiosk opt-in | No body; session UUID | 200 ClassSession |
| GET | `/api/v1/attendance/daily` | Admin | Optional `date` | 200 DailyAttendance[] |
| GET | `/api/v1/attendance/teachers/{id}` | Admin | Required `from`, `to`; optional `limit`, `offset` | 200 DailyAttendance[] |

Legacy kiosk opt-in rows are 404 unless KIOSK_ROUTES_ENABLED=true on a restricted deployment. For phone attendance and admin recovery closure use the implemented API table in TEACHER_ACCESS_PLAN.md; never proxy the legacy rows from the phone gateway.

Success bodies are raw objects/arrays, with no `{data: ...}` envelope. Empty lists are `[]`. Health/readiness 503 bodies are status objects, not the normal error envelope.

### Queries and pagination

- Teacher `active`: omit or `all` for all; `true` for active only. `false` is invalid. Results sort by employee code. There is no global search or inactive-only API.
- Teacher/history `limit`: default 50, integer 1–100; `offset`: default 0, nonnegative integer. No total count. Use Previous and Next; a full page may have an empty following page. Never imply client filtering on one page searched all teachers.
- Admin arrivals `date`: defaults to school-local today. `status`: defaults to `pending`; explicit values `pending`, `confirmed`, `rejected`. No all-status value. Queue sorts by arrival time then ID; no pagination parameters are implemented.
- Daily `date`: defaults to school-local today. Daily report is unpaginated.
- Dates: real `YYYY-MM-DD`, year >= 1. History requires `from <= to` and at most 366 days inclusive, sorted ascending by date, then paginated. Inactive teacher history remains available.

### Request examples

```json
{
  "employee_code": "T-001",
  "first_name": "Mali",
  "last_name": "Example",
  "date_of_birth": "1990-05-20",
  "email": "mali@example.com",
  "phone": "+8562012345678"
}
```

Only employee code and first name are required. Optional fields may be omitted or null; blank optional strings normalize to absent. Employee code trims and uppercases, max 32 ASCII letters/digits/dot/underscore/hyphen. Trimmed first name is required, max 60 Unicode characters; last name max 60. DOB must be a valid past date. Email max 254 characters, valid simple email form, unique case-insensitively. Phone is 5–30 characters when supplied. Do not require a last name.

StartSession:

```json
{ "employee_code": "T-001", "classroom_id": "<classroom UUID>", "subject": "Mathematics" }
```

Phone clients omit employee_code and send `{classroom_id,subject?}` to their owned
start route. Populate that UUID from GET `/api/v1/teacher/classrooms`; do not type
or derive it from the visible label. The legacy kiosk can still submit free-text
`room` instead of classroom_id, but new frontends must not. Subject is optional,
max 200, blank becomes null. Reject reason trims to 1–1000 Unicode characters.
Never send client timestamps or actor names.

### Wire types

```ts
type ArrivalStatus = 'pending' | 'confirmed' | 'rejected';
type UUID = string;
type ISODate = string;       // YYYY-MM-DD, preserve as a calendar date
type ISOTimestamp = string;  // RFC3339 timestamp, display in the school zone

interface Teacher {
  id: UUID;
  employee_code: string;
  first_name: string;
  last_name: string | null;
  full_name: string;         // backend-derived display value
  date_of_birth?: ISODate;
  email?: string;
  phone?: string;
  active: boolean;
  created_at: ISOTimestamp;
  updated_at: ISOTimestamp;
}
interface Arrival {
  id: UUID;
  teacher_id: UUID;
  attendance_date: ISODate;
  arrived_at: ISOTimestamp;
  status: ArrivalStatus;
  confirmed_by?: string;
  confirmed_at?: ISOTimestamp;
  rejected_by?: string;
  rejected_at?: ISOTimestamp;
  reject_reason?: string;
}
interface ClassSession {
  id: UUID;
  teacher_id: UUID;
  classroom_id?: UUID;       // omitted only for legacy free-text sessions
  attendance_date: ISODate;
  room: string;              // code snapshot at class start
  subject: string | null;
  started_at: ISOTimestamp;
  ended_at: ISOTimestamp | null;
}
interface Classroom {
  id: UUID;
  code: string;
  name: string | null;
  active: boolean;
  created_at: ISOTimestamp;
  updated_at: ISOTimestamp;
}
interface DailyAttendance {
  attendance_date: ISODate;
  teacher_id: UUID;
  employee_code: string;
  full_name: string;
  arrival_status: ArrivalStatus | null;
  arrived_at: ISOTimestamp | null;
  confirmed_by: string | null;
  confirmed_at: ISOTimestamp | null;
  left_school_at: ISOTimestamp | null;
  first_session_started_at: ISOTimestamp | null;
  last_session_ended_at: ISOTimestamp | null;
  sessions_count: number;
  total_room_minutes: number;
  open_session_id: UUID | null;
  stale_open: boolean;
}
interface ApiError {
  error: { code: string; message: string; field?: string };
}
```

Preserve omitted optional fields versus explicit nulls. Backend IDs belong to different resources: use `teacher.id` for profiles/history, `arrival.id` for decisions/status, and `session.id` for ending a class.

### Errors and UI behavior

Example: `{"error":{"code":"VALIDATION_ERROR","message":"is required","field":"first_name"}}`.

| HTTP | Codes | UI response |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Map known `field` to form controls; show summary for unknown/general fields. |
| 401 | `UNAUTHORIZED` | Clear private UI state and redirect an expired/revoked session to login. Invalid login uses INVALID_CREDENTIALS. Existing API-key tools still treat key failures as configuration errors. Never ask browser users for the shared key. |
| 404 | `TEACHER_NOT_FOUND`, `CLASSROOM_NOT_FOUND`, `ARRIVAL_NOT_FOUND`, `SESSION_NOT_FOUND`, `NOT_FOUND` | Missing/expired resource state with safe navigation; refresh classrooms after classroom errors. |
| 405 | `METHOD_NOT_ALLOWED` | Treat as a client integration error. |
| 409 | `DUPLICATE_EMPLOYEE_CODE`, `EMAIL_IN_USE` | Form conflict; preserve entries. |
| 409 | `TEACHER_INACTIVE` | Explain unavailable teacher action; admin can review status. |
| 409 | `ARRIVAL_REQUIRED`, `ARRIVAL_NOT_CONFIRMED` | Guide to check-in or waiting status; never unlock teaching locally. |
| 409 | `ARRIVAL_ALREADY_CONFIRMED`, `ARRIVAL_NOT_PENDING` | Another action won; refetch arrival/queue. |
| 409 | `SESSION_OPEN_EXISTS`, `SESSION_ALREADY_ENDED` | Refetch available state or offer admin-assisted recovery; no automatic repeat writes. |
| 408 / 504 | `REQUEST_CANCELED` / `REQUEST_TIMEOUT` | Explain uncertainty, allow state refresh; never fabricate a successful mutation. |
| 500 | `INTERNAL` | Generic retry/support message; no internal details. |

Other 4xx responses can use `HTTP_ERROR`. Handle network failures and non-JSON gateway responses separately. Log request IDs and sanitized operation names, never keys, cookies, identity tokens or full personal records. The Go router has RequestID middleware; preserve correlation information where available.

## 7. Interaction rules and backend gaps

The legacy limitations below describe the implemented backend. Personal-phone
screens must use the implemented authenticated current-state and ownership contract
in TEACHER_ACCESS_PLAN.md, rather than exposing these legacy
routes or treating browser storage as recovery. Admin approval/report semantics
below still apply.

### Arrival and confirmation

Arrival POST is idempotent for pending/confirmed rows and returns the existing ID/time. A rejected re-request returns the same ID reset to pending with a new arrival time and decision metadata cleared. Use GET for status polling; never POST as passive refresh because it can reset a rejection. Disable duplicate submissions, but rely on server responses for concurrency safety.

Poll pending status conservatively (suggested initial interval 10 seconds), pause when hidden/offline, stop after a terminal state/unmount, and provide manual refresh. Admin queue changes should refresh the queue and relevant reports. Queue responses contain teacher IDs, not names/codes: enrich through protected teacher detail reads with bounded concurrency, or list pages; never assume the first 50 teachers include everyone.

A shared kiosk needs a safe method to restore the intended arrival ID after navigation without exposing the previous user's data. Browser memory or session storage can assist within one flow, but is not authentication or reliable recovery. Use an explicit reset/next-person action in that optional kiosk deployment. Personal-phone state recovery uses M10 authenticated current-state GET.

### Teaching and recovery

Start requires an active teacher and today's confirmed arrival. A previous-day open class also blocks a new start. End uses the returned session ID and is allowed after midnight or teacher deactivation. Repeat end returns 409, not an idempotent 200.

The API has no public open-session discovery. Do not expose an admin key or privileged daily-report endpoint to solve this on the teacher screen. Initial supervised-kiosk scope may preserve the current ID during the active flow and offer admin assistance after loss. Admins can inspect a report's `open_session_id`, although the active-only daily roster omits deactivated teachers; history of recorded days can help when the teacher/date are known.

M10.5 implements the authenticated current-state API for personal-phone refresh/device-change recovery. Keep any optional legacy kiosk assistance separate. An unrestricted employee-code lookup would expose attendance information. Offline writes are out of scope; a browser timer is display-only and never authoritative.

### Reports and calendar dates

Daily roster uses **currently active teachers even for a past date**. An absent teacher has null arrival fields, zero totals, null open ID and false stale flag; absence is not an arrival status enum. History includes recorded arrival dates only, so missing days do not prove absence. No school-departure API currently writes `left_school_at`; do not render a functional "Leave school" control.

Completed-session minutes count only on confirmed days; open sessions contribute zero minutes. Stale means strictly older than eight hours and never causes auto-close. Do not sum first-start to last-end as total teaching time. Render backend totals. Daily report ordering is by employee code; history is by date ascending.

Use the same IANA timezone as Go's `SCHOOL_TZ`. Keep date-only values as strings and display timestamps with an explicit zone. Avoid `new Date('YYYY-MM-DD')` conversions that shift dates. On a school-day boundary, refresh authoritative state; retain an older open session's ID so it can be ended.

## 8. Environment and local operation

Proposed frontend `.env.example` (these variables do not exist in the backend config):

```dotenv
# Server only. No /api/v1 suffix; the server client adds it exactly once.
GOODHANDS_API_BASE_URL=http://127.0.0.1:8080
# Public display configuration; must match the backend SCHOOL_TZ.
NEXT_PUBLIC_SCHOOL_TZ=UTC
# Initial proposed timeout; validate and tune against Go's default 5s request budget.
GOODHANDS_API_TIMEOUT_MS=7000
# Go owns accounts/sessions. No admin password, database URL or service API key here.
# Final cookie/Origin/CSRF settings must match the agreed backend M7 contract.
```

Never use `NEXT_PUBLIC_GOODHANDS_ADMIN_API_KEY`. Only public timezone/display values belong in browser environment variables. Deploy HTTPS, production-secure cookies, agreed trusted browser origins and private backend networking. If the frontend is a separate Compose project, explicitly arrange a shared network/service DNS or a reachable host endpoint; `localhost` inside its container refers to itself.

Local sequence after frontend scaffolding: start the already-prepared Go service on 8080; check `/ready`; provision an admin through the controlled CLI, and configure the frontend server environment/trusted origin for localhost:3000; run the frontend on 3000. Use `/api/backend/v1/...` from browser code. Do not copy PostgreSQL bootstrap/runtime passwords into the frontend, connect it directly to the attendance database, or run Go migrations from frontend startup.

Use disposable databases for browser acceptance. Existing backend integration tests truncate tables and require their scratch-database guards. Frontend tests should not call those suites or target valuable data. The existing `scripts/smoke.py` and Postman collection belong to the backend repository and are reference/acceptance aids; they are not a browser login implementation.

## 9. Admin frontend milestones

The starter has been migrated to Next.js 16.5.0 / React 19.3.1 with strict TypeScript, Tailwind 4 and accessible shared primitives. The English shell, authentication, teacher registry/onboarding, live dashboard/arrival approvals, classroom management and admin class recovery are implemented and locally checked. Full reports and deployed release acceptance remain pending. Keep boxes unchecked until the work and its verification are complete. Backend completion does not complete frontend milestones.

### F0 — Scope and foundation

- [x] Record admin-only delivery with a separate teacher portal for activation and attendance.
- [x] Migrate the Vite starter to Next.js App Router and pin dependencies; target Node 24 LTS. Gateway implementation remains in F1.
- [x] Confirm English UI language.
- [x] Adopt the supplied Good Hands Laos logo and matching blue/cyan theme.
- [x] Confirm local scope: English, Good Hands Laos branding, Asia/Vientiane timezone, admin origin http://localhost:3000 and Go origin http://127.0.0.1:8080. The separate teacher portal uses its configured backend origin; production hosting/origins are F6 deployment decisions.
- [x] Record backend reference revision `a7ad5b5` and schema-11 readiness requirement. Live readiness and disposable backend acceptance have not been executed in this foundation step.

### F1 — Authentication, gateway and application shell

- [x] Implement login, me/session restoration, logout and password change; forgotten passwords direct staff to operator recovery.
- [x] Relay only the admin role cookie, preserve secure attributes/deletion, hold CSRF in memory and validate exact Origin on mutations. Never attach an API key.
- [x] Protect pages and data operations; clear private state on session expiry. Handle invalid credentials, CSRF failure, rate limits and timeouts explicitly.
- [x] Add an explicit method/path/query allowlist, typed DTO validation, request limits, no-store responses and sanitized errors/logging.
- [x] Build responsive navigation, shared button/card/badge/input primitives, mobile navigation dialog and loading/placeholder/error/not-found states. Feature-specific forms/dialogs remain with their milestones.
- [x] Add frontend AGENTS.md, README, validated environment examples and build/runtime instructions. Final deployment acceptance remains F6.

### F2 — Teacher registry and onboarding

- [x] Build paginated all/active registry, registration and detail pages; preserve form inputs on conflicts.
- [x] Add activate/deactivate confirmation, explaining revoked sessions and preserved open classes/history.
- [x] Show unconfigured/pending/expired/configured login status for each selected teacher.
- [x] Issue/replace invitations after explicit login-email confirmation. Allow profile-only creation and retry issuance from the saved profile.
- [x] Show setup URL once for private sharing with expiry and replacement feedback; keep links/tokens out of persistence, logs and analytics.
- [x] Handle inactive teachers, existing credentials and login-email conflicts. Existing credentials use operator recovery.

### F3 — Dashboard and arrival decisions

- [x] Derive dashboard summaries from the selected school-date report; label their current-active-roster scope.
- [x] Build date/status queue with reliable bounded teacher-name enrichment and manual refresh/polling paused when hidden/offline.
- [x] Confirm only after physical verification; reject with required reason. Refetch after competing decisions or ambiguous failures.
- [x] Refresh affected dashboard/report views after successful decisions.

### F4 — Classrooms and class recovery

- [x] Build paginated classroom list/detail/create/edit and active/inactive/all filters.
- [x] Add activation/deactivation and confirmed deletion of unused rooms; offer deactivation on CLASSROOM_IN_USE.
- [x] Preserve historical classroom code snapshots in attendance displays.
- [x] Close open classes from report/history IDs with a required reason, including inactive teachers and prior-day classes. Refetch after conflicts; never backdate or auto-close.

### F5 — Reports

- [x] Build daily date selector and attendance table using backend totals, null/absent states and open/stale indicators.
- [x] Build paginated teacher history with required date bounds of at most 366 inclusive days and inactive-teacher support.
- [x] Display timestamps in the configured school timezone and keep date-only strings unchanged.
- [x] Explain current-active daily roster versus recorded-only history. Avoid invented totals, departure controls or unsupported global search.

### F6 — Verification and delivery

- [x] Test gateway credential boundaries, Origin/CSRF, cookies, expiry/logout/password revocation, error mapping and date/null handling with isolated frontend fixtures.
- [x] Verify frontend role-cookie isolation, competing decisions, pagination, duplicate/conflict handling and inaccessible protected pages after logout in fixture browser workflows.
- [x] Check keyboard/dialog focus, labels, announcements, automated contrast/accessibility, responsive layouts and offline/timeout feedback in browser workflows.
- [x] Run lint, types, unit tests and configured production build locally on Node 24 LTS; verify production HTTPS cookie relay, protected writes, revocation, readiness and browser bundle boundaries.
- [x] Prepare Render configuration and document Node hosting, HTTPS, private Go connectivity, origins, rate/body limits, rollback and session revocation in `docs/DEPLOYMENT.md`.
- [ ] Run full browser workflows against isolated real Go/PostgreSQL and the updated separate teacher portal: invitation replacement/activation, teacher arrival, approval, classroom-based start/end, reports and admin recovery.
- [ ] Execute the configured Node 24 CI workflow for the release commit and record its remote run URL/result.
- [ ] Deploy backend/database and frontend, configure DNS/TLS/shared-origin teacher routing and ingress controls, then complete real-device deployed browser acceptance and rollback drill.

## 10. Review findings and release risks

1. **Frontend authentication integration is new work.** Use the implemented Go auth contract after backend release acceptance. Forward Go-validated sessions; a shared-key fallback would defeat individual session revocation.
2. **Kiosk endpoints have no caller ownership checks.** A remote caller knowing a code or session ID can invoke actions if deployment exposes them. Network/device controls are required for the initial kiosk scope; personal teacher access requires a stronger identity model.
3. **Teacher recovery uses M10.5.** Use authenticated current-state GET for refresh/device change, and admin recovery closure for inactive teachers. Do not substitute public lookups or local storage.
4. **The API is a manual contract.** There is no generated OpenAPI contract in this review. Maintain schemas/fixtures against Go DTOs and integration evidence; TypeScript alone does not validate network responses.
5. **Queues/reports can grow.** Only teacher/history reads are paginated. Consider backend pagination/search/count endpoints if school size makes current reads too large. Bound name-enrichment concurrency.
6. **Reports have specific historical semantics.** Current active roster and recorded-only history can be mistaken for historical enrollment or absence records; labels must explain the scope.
7. **Identity and audit are currently limited.** M7.6 records individual actors for new session-authenticated arrival decisions; legacy API-key events remain shared and no audit-read endpoint exists. Historical API-key rows retain shared attribution.
8. **Separate repositories can drift.** Record the backend commit associated with this handoff when creating the frontend repository. Agree API changes with the backend and add contract fixtures; keep secret configuration separate.

## 11. Next action and handoff checklist

Finish F6 external acceptance: deploy the backend/database first, supply its reachable URL to the prepared Render admin service, run remote CI and coordinate teacher-portal integration. See [deployment runbook](docs/DEPLOYMENT.md). Coordinate the separate teacher portal for invitation activation, teacher arrival/class workflows and deployed cookie acceptance. F1 provides protected admin layouts/pages, a browser session boundary and the explicit auth gateway. Add business endpoints deliberately with their own DTO/query validation and Go session authorization as each feature is implemented. Backend M7/M10/M13/M14 contracts support integration now; verify the running deployment and backend revision rather than treating documentary acceptance as live readiness.

Keep this file as the canonical frontend plan and the five companion contracts in `docs/`. Teacher access documentation is referenced but is not included in this handoff; obtain it from the backend repository when coordinating teacher-portal acceptance. Keep backend source/evidence references distinct from local frontend files. Do not copy backend secrets or run migrations from frontend startup.

### Progress log

- 2026-12-30 — Implemented Lao localization. Lint, typecheck, 35 unit tests and production build passed. All 32 browser scenarios passed, followed by 6 focused language/report scenarios after the final date/catalog refinements. Lao input values survive language switching and reload. Catalog placeholders and desktop/mobile layouts checked.


| Date | Item | Result |
|---|---|---|
| 2026-11-10 | Frontend handoff drafted | Backend source reviewed; API, limitations, proposed stack, access boundaries and F0–F6 acceptance criteria documented. No frontend code installed or implemented. |

| 2026-11-11 | Authentication scope planned | Selected Go-managed admin accounts/sessions, cookie-relay frontend, M7 dependency and separate proposed auth contract. No auth code exists yet. |
| 2026-11-14 | Backend M7.1 contract finalized | Updated frontend handoff with planned cookie/CSRF/Origin/expiry contract; no frontend code or backend auth implementation. |

### Change log

- 2026-12-30 — Added English/Lao display preference and localized UI/date formatting.


| Date | Change |
|---|---|
| 2026-11-10 | Proposed one separate Next.js frontend repository with teacher/kiosk and admin areas; existing backend remains authoritative for attendance/data rules. Authentication and recovery are explicit decisions, not existing backend features. |

| 2026-11-11 | Superseded the OIDC/server-key frontend proposal with Go email/password accounts and revocable sessions. Existing API contracts remain labeled current; planned auth contracts are in ADMIN_AUTH_PLAN.md. |
| 2026-11-14 | Backend M7.1 fixed cookie, CSRF, Origin and expiry details; F0 adoption remains open until the frontend repository records the decision. |

| 2026-11-17 | Backend M7 release acceptance completed on disposable native PG17.6; current contract and frontend dependencies reconciled. Frontend F0–F6 remain unstarted; no browser or cookie-relay execution claimed. |

| 2026-11-18 | Expanded planned frontend scope to personal-phone teacher login and owned attendance under backend M10. Added teacher routes, role-specific relay, current-state recovery and two-teacher browser acceptance. M7 admin integration remains available; teacher endpoints are proposals. |

| 2026-11-18 | User chose teacher personal-email/password login while preserving employee code for school identification. Teacher login body is proposed {email,password}; admin email login remains implemented. See teacher contract for canonical login-email provisioning and account separation. |

| 2026-11-24 | Backend M10.1 contract finalized in TEACHER_ACCESS_PLAN.md §9. Frontend must relay one role cookie, use login-email identity, reject credential/identity overrides and integrate owned current-state/attendance after backend implementation. M10.2–M10.6 and all frontend tasks remain open. |

| 2026-11-24 | M10.2 teacher persistence/schema 9 implemented; teacher login/ownership endpoints and frontend integration remain future work. Existing admin routes stay available; no teacher contract route is live yet. |

| 2026-11-24 | M10.3 implements teacher CLI and auth services with email login, role-separated sessions and revocation. Teacher HTTP/cookies/config still wait for M10.4 and owned attendance for M10.5; frontend integration remains gated. |

| 2026-11-24 | M10.4 implements teacher auth HTTP/cookies/CSRF/Origin/login limits and role credential separation. Teacher F1 auth integration may proceed; new teacher config is mandatory. Arrival/current-state/class ownership and admin recovery closure still depend on M10.5; full phone release awaits M10.6/F6. |

| 2026-11-24 | M10.5 owns teacher arrival/class/current-state and admin recovery closure. Phone mode disables legacy kiosk paths by default; frontend must proxy the new teacher routes only. F3/F4 integration can proceed; M10.6 backend release and F6 browser acceptance remain open. |

| 2026-11-24 | M10.6 backend release acceptance passed on disposable native PG17.6. Published the implemented teacher contract and corrected obsolete current-state/recovery/audit limitations. Teacher/admin integration may proceed; every frontend F0–F6 checkbox remains open and production phone release requires browser/relay F6. |

| 2026-11-27 | M12.1 adds schema-10 physical classrooms, admin management APIs, teacher active-room dropdown and classroom-linked starts with historical code snapshots. Frontend F4 now uses classroom_id; legacy free-text room remains kiosk compatibility only. |

| 2026-12-07 | Reconciled admin-only scope, Vite starter versus Next.js target, implemented onboarding and F0–F6 delivery tasks. No frontend implementation or browser acceptance claimed. |

## Foundation decisions — 2026-12-07

- English selected by the user. GoodHands branding and Asia/Vientiane timezone are provisional and configurable. Final origins/hosting require deployment decisions.
- Node 24 LTS target (`.nvmrc`); local checks initially ran on installed Node 26.13.1. Next.js 16.5.0, React 19.3.1 and all direct dependencies are pinned with an npm lockfile.
- Use the supported Webpack bundler for dev/build: Turbopack stylesheet workers failed to bind a local port in this environment; the Webpack production build passed.
- Pure config validation and server-only environment entry point are separate from explicitly enumerated public display config. No catch-all proxy, shared key or live backend calls are implemented.
- CI configuration is added; remote CI execution and deployed authenticated acceptance are not claimed.

## Foundation verification — 2026-12-07

- Passed lint with zero warnings, TypeScript route generation/type checking, formatting and configured Webpack production build.
- Four configuration tests passed: defaults/public boundary, production origins, URL validation with sanitized errors, timeout/timezone validation.
- Three Playwright tests passed against the production build using local Brave/Chromium: desktop navigation/404/no backend calls; mobile keyboard dismissal/focus return/navigation/no horizontal overflow; axe checks on overview and open mobile navigation with zero violations. Fixed the brand link accessible-name mismatch found in the initial run.
- Browser static assets contain no server environment setting names or configured upstream origin in the inspected build. No live backend or database operations were performed.
- Local runtime was Node 26.13.1; Node 24 LTS is the configured project/CI target. CI has not been executed remotely. Authentication, business API integration and cross-portal acceptance remain pending.

## Logo and theme update — 2026-12-07

Adopted the user-supplied Good Hands Laos JPG as the sidebar/mobile navigation logo and browser icon. The original image is preserved; a public copy is served from `public/branding/good-hands-laos.jpg`. Updated shared theme tokens, navigation, focus/selection colors, overview banner and secondary cards to match its blue/cyan palette, with small green/yellow/red brand accents. School timezone and hosting decisions remain pending.

Logo/theme verification: lint and configured production build passed; three existing Playwright navigation, mobile-focus and axe accessibility checks passed after the update. Verified the public logo copy matches the original file exactly. The temporary verification server is stopped; the development server remains stopped.

## F0/F1 completion — 2026-12-07

- User confirmed the local display/origin choices and confirmed successful login/dashboard access using their existing real admin account. No password was shared in chat.
- Implemented login/me/logout/password at `/api/backend/v1/auth/{action}`, with exact method/path/query/body allowlists, streaming 4 KiB limits, strict role-cookie selection, validated cookie relay/deletion, Origin and CSRF checks, no shared-key fallback, no-store responses and timeout/error feedback.
- Protected layouts and account pages use request-scoped Go `me`; a browser boundary checks navigation/focus, hides private UI on failure, and applies the default 30-minute idle guard without periodic renewal. Logout and password change reload to login to clear client state.
- Added settings/account controls, dedicated `/admin/password`, password confirmation/policy feedback and operator recovery instructions. Invalid current passwords and CSRF errors preserve a valid session. Auth forms use POST and wait for client handlers before enabling login submission.
- Actual live backend checks: `/ready` 200, unauthenticated auth/me 401 UNAUTHORIZED, foreign-origin login 403 CSRF_INVALID. Real login/dashboard additionally confirmed by the user.
- Eight unit/config checks passed. Isolated browser checks cover the auth gateway and responsive/accessibility workflows using synthetic accounts, not the user's database. Real-account password change/logout and deployed HTTPS cookie acceptance are not claimed from these fixtures.
- Production hosting and teacher portal release coordination stay in F6. F2–F5 business screens remain placeholders.

Final F1 verification: eight unit/config tests and eight Playwright browser tests passed; lint, route/type checking, formatting, diff checks and the configured Webpack production build passed. Local checks ran on Node 26.13.1; Node 24 LTS remains the pinned project/CI target. Remote CI and deployed production acceptance have not run.

## F2 completion — 2026-12-07

- Added protected `/admin/teachers`, `/admin/teachers/new` and `/admin/teachers/[id]`: all/active filters, bounded limit/offset pagination without totals, registration with optional surname/contact/DOB, detail display and confirmation for activity changes. Conflicts preserve form input; profile creation navigates to the saved profile before invitation issuance.
- Added explicit teacher and onboarding gateway routes with session-only forwarding, exact Origin/CSRF for mutations, UUID/query/field/DTO validation, duplicate JSON rejection, streaming 4 KiB request limits and no-store responses. No teacher deletion, profile editing, global search or inactive-only query is exposed.
- Login status supports unconfigured/pending/expired/configured states. Admins separately confirm the login email and replacement; configured credentials direct staff to operator recovery. Issuance errors are retryable from the saved profile.
- Setup links use the backend URL unchanged and appear only in transient dialog state; closing, navigation, page hiding and logout discard them. Late responses after dismissal cannot restore a link. Clipboard sharing is explicit and no automatic email is sent. Teacher activation remains in the separate teacher frontend.
- Verification: 13 unit/config tests passed; all eight existing auth/navigation browser checks passed, and the final targeted run passed all four F2 browser workflows. Coverage includes registration conflicts, saved-profile invitation failure/retry, replacement confirmation/new link, link clearing, activity controls, status variants, email conflict, pagination, gateway denials and mobile/axe accessibility. Fixed the loading landmark and profile-link accessible names found during verification.
- Browser verification used the isolated synthetic service; no teacher records or invitations were created in the user's backend/database. Live cross-portal activation and deployed acceptance remain F6.

Final F2 checks: lint, route/type checking, formatting, diff checks and the production build all passed after the final fixes. The temporary frontend/fixture ports 3000/3100/3101 were confirmed closed. No backend/database process was stopped.

## Browser tab icon — 2026-12-07

Added a circular SVG tab icon with transparent corners, using the emblem from the supplied logo inside a white circle with a blue border. Metadata points to the new icon URL; the full portal logo and Apple touch icon remain available separately.

Tab icon verification: lint and route/type checking passed; the SVG was rendered locally and visually inspected.

## F3 completion — 2026-12-07

- Connected `/admin` to the protected daily report: school-date selector, active-roster/pending/confirmed/open counts, backend completed-minute totals, no-arrival/rejected totals, stale-class warning and a six-teacher snapshot. Labels explain the currently active roster even on past dates. Full reports/history remain F5.
- Connected `/admin/arrivals` with date/status filters, explicit empty/loading/error/offline states and safe manual/15-second refresh while visible and online. Focus, reconnect and generic cross-tab notifications refresh attendance data; Today views recover on school-date changes, while explicit dates stay pinned.
- Resolved teacher names by unique UUID with at most four parallel profile calls, including inactive teachers and IDs beyond the first registry page. Missing profiles remain explicit and confirmation stays disabled until identity is available.
- Added physical-verification confirmation and rejection with a required, trimmed 1–1000-character Unicode reason. Only the arrival UUID is submitted; Go chooses the actor and timestamps. Conflicts, missing resources and uncertain network results refetch state, preserve clear feedback and never replay a write automatically. Offline/read failures pause decisions.
- Added allowlisted daily/queue/confirm/reject gateway routes with role-cookie isolation, exact Origin/CSRF, strict query/body/DTO validation, 4 KiB request limits, timeout handling and no-store responses. Existing report data and dashboard caches are refreshed after decisions; future F5 views reuse that data boundary.
- Verification: 19 unit/config checks passed. In the full 17-case browser run, all 12 prior auth/registry/navigation checks and four F3 checks passed; the rejection-field label issue was corrected, then all five F3 cases passed in a targeted rerun. Browser coverage includes roster scope/totals, stale/open indicators, teacher lookup beyond page 50, confirmation/rejection, competing/ambiguous decisions without replay, offline/read-failure recovery, invalid filters, gateway denials and mobile/axe accessibility.
- Tests used the isolated synthetic service and did not change the user's backend/database. Live school approval workflows and deployed cross-portal acceptance remain F6.

Final F3 checks: lint, route/type checking, formatting, diff checks and the configured production build passed after the rejection-label correction. The mobile arrival queue screenshot was visually reviewed. Frontend/test ports 3000/3100/3101 were confirmed closed; backend/database processes were not stopped.

## F4 completion — 2026-12-07

- Added protected classroom list/new/detail pages with all/active/inactive filters, bounded pagination, duplicate-code feedback, code/name editing and activity confirmation. PATCH sends only changed fields, blank names clear the optional value, and unrelated fields are preserved.
- Deletion requires explicit confirmation and handles empty 204 responses. CLASSROOM_IN_USE preserves the room and offers deactivation; no historical class rows or room snapshots are removed.
- Added reason-based class closure from dashboard report IDs and `/admin/teachers/[id]/recovery`, linked from every teacher profile. Recovery history is date-bounded (maximum 366 inclusive days), paginated and available for inactive teachers and prior-day classes. It describes recorded days rather than inventing absent rows. Full report/history display remains F5.
- Closure sends only `{reason}` to the session endpoint. Go chooses server current time and audited identity; no teacher reactivation, backdating or auto-close is implemented. Successful closure feedback preserves the original class start and historical room code, even after classroom renaming. Competing/missing/uncertain results refetch records without automatically replaying closure. Offline actions are paused.
- Added allowlisted classroom CRUD, teacher-history and admin session-end gateway routes with independent session forwarding, exact Origin/CSRF, UUID/query/body/DTO validation, strict 4 KiB bodies, sanitized errors and no-store responses.
- Verification: 24 unit/config tests and the full 24-case browser suite passed. F4 coverage includes filters/pagination, create conflict input preservation, selective PATCH/name clearing, activity, unused-room 204 deletion, in-use deactivation, historical snapshots, required closure reason, inactive prior-day recovery, competing/ambiguous closure without replay, and invalid gateway requests. The browser service uses synthetic data and does not mutate the user's database.
- Production/deployed acceptance and real-backend cross-portal recovery remain F6.

Final F4 checks: lint, route/type checking, formatting, diff checks and the configured production build passed. After preserving concurrent classroom edits during activity changes, the focused browser check passed with an explicit remote-name-change assertion. Local checks ran on Node 26.13.1; Node 24 LTS remains the project target. Frontend/test ports 3000/3100/3101 were confirmed closed; backend/database processes were not stopped.

## F5 completion — 2026-12-08

- Replaced the reports placeholder with protected `/admin/reports/daily`: date selector, semantic desktop table, mobile cards, backend class/minute totals, null timestamps and open/stale class indicators. It labels the currently active roster even for past dates and links each teacher to that date’s history.
- Added protected `/admin/teachers/[id]/history`, linked from teacher profiles. With no query it selects the last 31 school-calendar days; supplied filters require both real date bounds with at most 366 inclusive days. Previous/Next preserves date bounds and page size, resets offset when applying filters, and uses returned page length without invented totals. Inactive teachers and empty pages remain supported. Only recorded arrival days appear; missing dates do not prove absence.
- Reused independently session-authorized, no-store daily/history gateways and existing strict DTO/query validation. Times use the configured school timezone, date-only strings remain unchanged, counts include open classes and completed minutes use Go totals without a running timer. Report/history rows link to reason-based recovery; no departure, corrections or global search controls were added.
- Both views refresh manually, every 15 seconds while visible/online, and after focus/reconnect or attendance-change notifications. Errors/offline state retain and label the last loaded snapshot; Today follows school-day changes while explicit dates stay pinned. Initial read failures use the existing retry boundary.
- Verification: 24 unit/config tests passed; lint, route/type checking, formatting, diff checks and the configured production build passed. Three targeted reporting workflows passed after correcting fixture selection and awaiting completed pagination navigation in tests. The final full browser suite passed all 28 cases, including all four F5 workflows: backend totals/nulls and school-zone timestamps in a different browser timezone, responsive/axe checks, inactive recorded-only history and pagination, invalid filters, offline/read-error recovery and independent page/gateway session enforcement.
- Browser tests use the isolated synthetic service, including a browser timezone different from the school’s timezone; they do not mutate the user’s backend/database. Real cross-portal integration, CI on the Node 24 LTS target and deployed acceptance remain F6. Local checks ran on Node 26.13.1.

Final F5 verification: all 28 browser tests passed in 4.1 minutes, and the mobile report screenshot was visually reviewed. Frontend/test ports 3000/3100/3101 were confirmed closed. No backend/database process was stopped.


## F6 local verification and Render preparation — 2026-12-08

- Owner selected Render and `raphael.click`, and confirmed the backend/database are local only. Added an admin-first `render.yaml` with the canonical HTTPS origin, Node 24, manual deploys, an explicit unresolved backend URL and `/admin/api/health`. No Render resource, DNS record or deployment was created.
- Added no-store `/admin/api/health`: credential-free Go readiness request, redirect rejection, at most three-second timeout, and sanitized 200 ready / 503 unavailable bodies. Added `npm run verify:backend`, which performs only credential-free GET probes. Live local Go checks passed: readiness 200; auth/me, daily, classrooms and teacher auth/me 401 UNAUTHORIZED. Reviewed backend checkout revision `a7ad5b56ffe11d876b5e3e23a7994e980b03b6f9`; readiness alone does not prove the running binary's exact revision or authenticated workflows.
- Fixed duplicate/escaped duplicate auth JSON fields being accepted before upstream serialization. Auth now shares the existing strict top-level JSON reader; the new browser regression passed without issuing a login cookie. Existing body, Origin, CSRF and role-cookie behavior is preserved.
- Added `npm run test:production`: launches the actual production Next build behind ephemeral local HTTPS with a synthetic backend. It verifies Secure/HttpOnly/SameSite/host-only `__Host-` cookies, browser-inaccessible session cookie, unrelated/teacher-cookie stripping, exact Origin/CSRF, a classroom write, private report cache policy, password revocation, logout/deletion and unauthorized reads afterward. Readiness transitions to sanitized 503 when its owned fixture backend stops. Keys/fixture processes are cleaned up. A second check scans compiled browser JavaScript for server configuration and admin-key identifiers. This is local production-mode testing, not Render or real-Go acceptance.
- Extended the existing Node 24 CI workflow with a timeout, production HTTPS checks and seven-day failure artifacts containing only synthetic browser data. Remote CI execution is not claimed.
- Added `docs/DEPLOYMENT.md` with backend-first Render setup, exact production settings, DNS/TLS, rate/body/cache/log handling, rollback/revocation, shared-origin routing constraints and a real cross-portal/device release checklist. Read-only inspection of the adjacent teacher frontend found no invitation activation page and the older room-text class input; those must be updated in the teacher repository. Both roles must share the origin and secure mode under the reviewed Go contract; simply assigning different subdomains is insufficient.
- Actual checks: full browser suite **29/29 passed** on Node 26.13.1; isolated **Node 24.22.1** lint, type checking, **24/24 unit tests** and configured production build passed. Both production HTTPS/bundle checks **2/2 passed on Node 24.22.1**. Formatting and diff checks passed. A temporary Node runtime under `/tmp` was used without changing the project's dependencies or system Node.
- F6 remains open only for real Go/PostgreSQL + teacher-portal integration, remote CI, Render/backend deployment and deployed DNS/TLS/browser/ingress/rollback acceptance. The user's existing database was not mutated and backend/database processes were not stopped.

Final cleanup: frontend/test ports 3000/3100/3101 were confirmed closed; the production harness cleaned up its temporary HTTPS proxy, frontend, fixture backend and TLS keys. Final lint, formatting and diff checks passed.


## Shared-host admin path support — 2026-12-15

- Updated the admin Next.js app to build under `/admin`: dashboard and protected routes use a route group so public URLs are `/admin`, `/admin/arrivals`, and so on; login is `/admin/login`; browser gateway and readiness paths are `/admin/api/backend/v1/*` and `/admin/api/health`. Browser links use base-path-aware Next.js navigation, while fetches, form actions, image assets and full-page auth redirects include the public prefix explicitly. Server redirects use route-relative paths so Next.js applies `basePath` once.
- Updated Render Blueprint domain/auth origin to `goodhands.raphael.click`, health path to `/admin/api/health`, local instructions, and deployment runbook. Cloudflare/shared ingress must preserve `/admin` when proxying to Render and route `/teacher` to its separate service; ingress has not been configured.
- Verification: lint, route type generation/typecheck and configured Webpack production build passed. Browser/unit tests were not run for this change. No server or deployment was started.

## Teacher period teaching-time and hourly estimate — 2026-12-22

- Added a teacher-specific period summary within Attendance history. It identifies the teacher, employee code and inclusive date range, and shows recorded days, total class count including open classes, completed minutes, hours/minutes, decimal hours and open-class review warnings. A manual load reads all history pages using the existing session-authorized gateway, independently of the table's page/offset. Invalid teacher/date/order/duplicate data or failed pages cannot publish partial totals. Summary snapshots are labeled with their load time and must be reloaded before use.
- User selected an hourly rate entered for each report. Rate and currency/unit stay only in component state. The estimate uses exact completed minutes × rate ÷ 60 with integer decimal arithmetic and one final half-up rounding to two decimal places; rounded displayed hours are not used for pay. Go remains authoritative for credited daily minutes, confirmed-day rules and open classes. No database, saved rates or payroll/payment write was added.
- The existing API does not list completed class sessions, rooms or subject/course details for an admin report. These requested details remain blocked on a backend contract extension; requirements and implementation limits are in [TEACHER_REPORTING_PLAN.md](docs/TEACHER_REPORTING_PLAN.md). Daily report teacher names lead to history, where the period can be selected. Inactive teachers remain supported through their profiles.
- Verification: lint, route type generation/typecheck, formatting of changed feature/test files, diff checks, all **28 unit tests**, and all **5 reporting browser tests** passed on local Node 26.13.1 with Brave/Chromium. Browser checks cover independent page/period totals, inactive/open classes, exact hourly estimates, failed refresh with no partial/stale estimate, mobile overflow and axe accessibility. Corrected existing reporting browser fixture requests to use the deployed `/admin/api/backend` prefix. Production build with explicit HTTPS admin origin and local Go URL passed outside the sandbox; sandboxed attempts failed in Next's TypeScript subprocess config reader. Tests used only synthetic local accounts/services; no deployed school data was changed and no deployment was performed. Node 24 remains the pinned deployment target.

## Class and subject summary at the end of history — 2026-12-22

- User authorized changes to the Go backend as well as this admin repository. Moved Teacher period summary after the recorded-day table and pagination. It now lists every class in the selected period, historical classroom code, subject or missing-subject label, school-zone start/end times, state and credited time. Subject summaries and full-period teaching totals precede the existing transient hourly-rate estimate.
- Added exact GET gateway `/admin/api/backend/v1/attendance/teachers/{id}/classes?from=...&to=...`, strict filters/UUID/DTO validation, no-store and independent Go session authorization. Invalid, mismatched, duplicate and inconsistent class/minute data cannot publish a pay estimate. This replaces the prior multi-request daily-page summary with one complete backend snapshot.
- Backend M15 implements the protected class report using one PostgreSQL statement for identity, all classes and authoritative view totals. Daily aggregate rounding is allocated chronologically to each class, so class/subject totals reconcile exactly with existing attendance totals. Open classes and unconfirmed days contribute zero. Inactive teacher history, empty periods and historical subject/room values are supported. Date range remains 1–366 days; periods over 10,000 classes fail explicitly and require a narrower range. No migration or privilege expansion was added.
- Verification: frontend lint/typecheck, 31 unit tests, all five reporting browser tests, then the final two affected gateway/report checks passed with Brave/Chromium, including mobile axe/overflow, bottom-of-page position, actual class subjects, sums, hourly estimates, filter/method denials and independent session/no-store enforcement. Changed source formatting, diff checks and configured production build passed. Backend build/vet/full unit suite passed; database-dependent existing cases were skipped in that run. The new actual PostgreSQL report regression passed on a disposable PG17.6 container after applying migrations only there, covering fractional-minute reconciliation, open/pending exclusions, inactive history, empty results and missing teachers. The container was removed; existing databases/volumes and secrets were untouched. Local Node was 26.13.1 and Go 1.27.4; Node 24 remains the deployment target.
- Deploy the backend before the admin frontend. No deployment was initiated by these changes and deployed acceptance remains pending. Contract/use instructions are in [TEACHER_REPORTING_PLAN.md](docs/TEACHER_REPORTING_PLAN.md) and both repositories' API guides.

## Subject management Render build repair — 2026-12-22

- Reviewed the failed Render build of `366c0dc` and preserved the existing uncommitted fixes: subject row actions use supported Button props/classes instead of unsupported `size`/`destructive` props, and BusinessPath includes the subject collection/item paths. Formatted the subject manager for readable maintenance.
- Verification: lint, route/type checking, all 31 existing unit tests, diff checks and a configured Webpack production build passed locally on Node 26.13.1. Build includes the subject management page and allowlisted subject gateway. No browser/navigation behavior was changed or browser suite run for this compile repair. Node 24 remains the Render target; no Render redeploy was initiated. The fixes must be committed and pushed before deploying the latest commit.

## Subject creation fix — 2026-12-23

The Add subject button now submits its form. The form clears only after a successful create request, so admins can correct their entries if the request fails. Lint, typecheck, all 31 unit tests, the production build and `git diff --check` passed. Live authenticated creation remains unverified.

## 2026-12-29 per-class role acceptance

Backend schema 13 stores teacher or assistant per class. One account may choose either role on each start. Historical sessions retain an unknown role. Admin report parser, role totals and report display passed unit, lint/type and 5 reporting browser scenarios plus the subject CRUD browser scenario.

Production migration/deployment and browser verification against the live backend remain pending. Operator access failed with SCRAM channel binding check failed.

## Per-teacher class counts by role — 2026-12-30

- Added Classes and hours by role to each teacher's period report. Teacher, Assistant and Role not recorded each show their own class-row count, credited hours/minutes and open-class count. The report remains scoped to the selected teacher and full date range, independently of history pagination. Open classes count as rows and are explicitly flagged; only backend-credited completed time contributes hours. Existing role-minute totals remain compatible.
- Verification: lint, typecheck, all 33 unit tests, targeted reporting browser check with mobile axe/overflow checks, changed-source formatting, diff checks and configured production build passed. The new regression covers multiple teacher/assistant rows, unknown roles, open rows and empty periods. Browser assertions verify independent class counts and credited time for both roles. Used synthetic local data; no backend/data changes or deployment. Local runtime is Node 26.13.1; Node 24 remains the configured deployment target.

## Repository-wide formatting repair — 2026-12-30

- Reproduced the GitHub Actions format-check failure and formatted all seven reported files: subject page/gateway/contract/manager/server module and attendance queue/date controls. Earlier role-summary verification checked changed report sources only and did not detect these existing repository-wide formatting failures.
- The full `npm run format:check`, lint, typecheck, all 33 unit tests, configured production build and diff checks passed locally. Changes are formatting only; browser tests were not repeated. Remote GitHub Actions execution remains unverified until these changes are pushed. Local Node is 26.13.1; CI targets Node 24.

## Full browser-suite base-path repair — 2026-12-30

- Fixed the 11 CI browser failures caused by remaining pre-base-path test URLs. Attendance/auth/classroom/recovery/teacher API checks now call `/admin/api/backend/v1/*`; foundation navigation starts at `/admin`, and its missing-page check stays within `/admin/*`. Old `/api/backend/*` requests were reaching Next.js 404 HTML, causing both wrong status assertions and HTML-to-JSON errors. Earlier focused report verification had not exercised these other suites.
- Updated the subsequent production HTTPS fixture tests to use `/admin/login`, `/admin/api/health` and `/admin/api/backend/v1/*`. Browser origins and cookie scope remain origin/root-based as required. Validation, role isolation, Origin/CSRF and authorization expectations were preserved; no application or backend code was changed.
- Verification: the full **31/31 browser suite passed in 3.8 minutes**, and both **2/2 production HTTPS/bundle checks passed** against the existing unchanged production build using synthetic local services and Brave/Chromium. Repository-wide formatting, lint, typecheck and diff checks passed. Owned test servers/proxies were cleaned up. Local Node is 26.13.1; remote Node-24 CI acceptance remains pending until the fixes are pushed. No live school records or deployment were changed.

## 2026-12-30 Lao language support

Status locally complete; deployment acceptance pending.

- [x] 2026-12-30 — Added English/Lao switching, a shared preference cookie, translated interface messages and Lao typography. English remains the default.
- [x] 2026-12-30 — Verified language persistence, core flows, preserved record values and both language layouts.
- [ ] Verify the deployed portals on the shared production domain.

Verification on 2026-12-30. Lint, typecheck, 35 unit tests and production build passed. All 32 browser scenarios passed, followed by 6 focused language/report scenarios after the final date/catalog refinements. Lao input values survive language switching and reload. Catalog placeholders and desktop/mobile layouts checked.
