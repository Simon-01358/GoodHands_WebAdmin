# Goodhands frontend guide and implementation plan

For teacher onboarding, copy the M14 guide into both frontend repositories. M14.3 routes are implemented; M14.4 consumer examples/final acceptance remain pending. [Teacher onboarding plan](TEACHER_ONBOARDING_PLAN.md).

Status: **proposed — implementation not started**  
Backend reviewed: **2026-11-24** · Auth contract finalized: **2026-11-14**
Target: a **separate frontend repository**, with one application containing personal-phone teacher and admin areas; supervised kiosk deployment is optional.

This document is a handoff for the frontend repository. Backend M0–M5 are complete; backend M7.2 storage, M7.3 operator CLI and M7.4 session services are implemented; M7.5 auth HTTP endpoints are available; M7.6 enables business-route session authorization; M7.7 regression coverage and M7.8 backend release acceptance are complete. The frontend milestones below are new work; unchecked boxes do not describe missing backend MVP work. Copy this document into the new repository as its initial `PLAN.md`, then maintain it there. Do not copy private backend `.env` files.

## Personal-phone scope update — 2026-11-18

The requested teacher journey is now login with personal email/password → request
arrival → wait for WebAdmin approval → start/end classes on a personal phone.
**Backend M10 teacher authentication, owned attendance/current-state recovery and admin recovery closure are implemented and release accepted (M10.6).** Read [TEACHER_ACCESS_PLAN.md](TEACHER_ACCESS_PLAN.md)
for the implemented API/DTOs, ownership, cookies, recovery, account provisioning and
legacy-route gating. The existing API reference in §6 describes the current
backend and must not be used as an unauthenticated phone gateway.

Admin and teacher integration can proceed against implemented M7/M10. Frontend
F0–F6 is unstarted; deployed phone release requires F6 browser/cookie-relay acceptance. The user selected operator CLI account provisioning and any-network attendance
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

Use one frontend repository and one Next.js deployment with two areas:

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

**Auth HTTP and business-route session authorization implemented (M7.5–M7.6).** The selected first-release login uses admin email/password accounts owned by Go. Backend M7.1 finalized the planned protocol; M7.2 adds storage only; M7.5 auth endpoints are implemented; M7.6 implements business-route authorization. The earlier proposed OIDC-provider model is superseded. See [the detailed admin authentication plan](ADMIN_AUTH_PLAN.md) for implemented auth storage/API/cookies/CSRF/provisioning and release evidence. Copy that companion document to the frontend repository alongside this guide.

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

Go protected routes now accept validated admin sessions or controlled X-Admin-Key access. Session-authenticated decisions have server-derived individual actors. Keep API-key compatibility for controlled internal scripts; do not add it to frontend user requests or use it as a fallback after session failure. Frontend admin integration can use completed M7 now; teacher integration waits for M10. UI mocks must not become a publicly accessible privileged proxy.

### Next.js endpoint policy

Proposed frontend paths use `/api/backend/v1/...`. Auth login/me/logout/password are explicit mappings to the Go auth API in the companion plan; these Go auth endpoints are implemented in M7.5.

- Use an explicit method/path allowlist. For phone mode, map only implemented M10 teacher self-service endpoints; never forward legacy public kiosk paths. Teacher registry, admin-arrival and report mappings require admin sessions. Keep optional kiosk deployments separately restricted.
- Validate JSON, queries and UUIDs; forward only the dedicated cookie for the requested role and its CSRF header. Do not forward arbitrary cookies, browser API keys, actor headers or user-controlled upstream hosts.
- Relay only the known auth Set-Cookie headers with correct host-only scope, security flags and deletion semantics. Implement cookie forwarding explicitly for both Route Handlers and Server Components; server fetch does not inherit browser cookies automatically.
- Check Origin/CSRF and preserve structured upstream errors. Restrict direct Go access and configure trusted proxies/origins; reject forged forwarding headers.
- Apply login/attendance rate and request-size limits. Teacher email/password login requires M10; employee code alone is never identity verification. Follow the confirmed school network policy.
- Use no-store for protected/attendance data and auth responses. Refetch authorized state after mutations; never share personal data through shared caches.

## 5. Frontend routes and repository layout

| Browser route (proposed) | Screen |
|---|---|
| `/` | Entry point to teacher or admin login |
| `/teacher/login` | M10 personal-email/password login |
| `/teacher` | M10 current arrival, approval status and open-class/start/end controls |
| `/teacher/password` | M10 password change and return to login |
| `/login` | Admin login |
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

## 9. Frontend milestones

All milestones below are **not started**. In the frontend repository, tick only completed work, date the result and maintain a progress/change log. Backend `PLAN.md` tracks the completed original MVP and backend authentication M7; frontend implementation remains tracked here/in the separate repository.

### F0 — Scope, identity and foundation decisions

- [ ] Confirm one app with authenticated personal-phone teacher + admin areas and mobile/tablet/desktop targets; decide whether a separate restricted kiosk deployment is needed.
- [ ] Select the hosting environment, supported Node version, compatible stable package versions and lockfile.
- [ ] Adopt the finalized backend M7.1 contract in the frontend repository: relay only `__Host-goodhands_admin` in production or `goodhands_admin_dev` on localhost, request CSRF through login/me, require the configured exact browser Origin, and handle 8h absolute/30m idle expiry. Backend implementation is available; frontend relay/browser verification remains pending.
- [ ] Adopt M10 owned current-state recovery and admin closure for inactive teachers; record the selected operator CLI provisioning and any-network attendance with admin physical verification. No fallback to public kiosk APIs.
- [ ] Confirm school timezone, UI language(s), branding and privacy/retention expectations for browser state.

Exit: written decisions, no unresolved assumption that the API key is a browser login or employee code is teacher authentication.

### F1 — Repository, shell and secure server integration

- [ ] Scaffold Next.js App Router, TypeScript strict, Tailwind, UI primitives, lint/format scripts and lockfile.
- [ ] Add frontend `AGENTS.md`, `README.md`, `PLAN.md`, `.env.example`, environment validation and server-only modules.
- [ ] After M7 acceptance, implement email/password login, authenticated me/logout, change-password form, session-cookie relay, expiry feedback and CSRF/Origin handling. No public signup; forgotten password directs to the operator reset process.
- [ ] Implement allowlisted Go API client/handlers, DTO schemas, error mapping, timeout/cancellation and no-store behavior.
- [ ] Create responsive layouts, navigation, loading/empty/error/not-found states and keyboard-accessible feedback.

- [ ] Integrate implemented M10.4 teacher email/password login/me/logout/password with role-specific cookie/CSRF relay; integrate the implemented M10.5 dashboard current-state restoration. Test admin/teacher cookies coexisting without role confusion. Staff provision/reset teacher accounts through the confirmed provisioning workflow.

Exit: a provisioned admin and (after M10) teacher each log in using their own role cookie; expiry/logout/revocation deny access and cross-role credentials fail. No API key is attached to browser calls or exposed in assets.

### F2 — Teacher registry

- [ ] Paginated list, all/active filter and profile display.
- [ ] Registration form with optional surname/contact/DOB and server field errors.
- [ ] Activate/deactivate confirmation with mutation feedback and cache refresh.
- [ ] Explicitly omit unsupported edit/delete/search features or label filtering as current-page only.

Exit: create/detail/deactivate/reactivate works, conflicts preserve form entries, no false pagination totals.

### F3 — Teacher phone arrival and admin queue (backend M10.5 APIs available)

- [ ] Teacher session-based arrival request/result; show server-derived identity/time and never submit a client-selected teacher code.
- [ ] GET status polling, pending/confirmed/rejected feedback and explicit rejected re-request action.
- [ ] Admin date/status queue, reliable teacher-name enrichment, confirm/reject with required reason.
- [ ] Handle competing decisions, auth expiry, day changes, offline failures and stale state.

Exit: initial/repeated/rejected arrival paths work and unconfirmed arrivals cannot start teaching.

### F4 — Teaching sessions and recovery

- [ ] Admin classroom create/list/read/edit/activate/deactivate UI using stable UUIDs; offer delete for unused rooms and deactivation on CLASSROOM_IN_USE. Never delete class history or treat subject as a classroom.
- [ ] Teacher active-classroom dropdown plus optional subject and session-owned start/end calls; submit classroom_id, handle inactive/stale selections by refetching, and restore the open class through current-state GET after refresh or device change.
- [ ] End-session feedback, repeat-end conflict and successful new class after closure.
- [ ] Previous-day open class recovery and admin closure with reason for inactive teachers; no auto-close or reactivation workaround.
- [ ] Block offline submissions, duplicate starts and unsupported auto-close behavior.

Exit: multiple classes per day, one-open-session conflict and agreed refresh/lost-state recovery are demonstrated.

### F5 — Reports

- [ ] Daily date selector/table with absent/null states, backend totals, open/stale indicators.
- [ ] Teacher history with required bounded dates, pagination and inactive-teacher support.
- [ ] School timezone formatting and clear distinction between absent daily roster and missing history rows.
- [ ] Optional CSV export of displayed authorized data only; document page/date coverage if added.

Exit: no-arrival, confirmed/completed, open/stale, rejected and deactivated examples render correctly without invented totals.

### F6 — Acceptance and delivery

- [ ] Meaningful unit/component tests for form/error/date/null handling; server tests for authorization and upstream credential boundaries.
- [ ] Playwright against isolated M10 stack: two teacher contexts plus admin, full approval/class flow, cross-teacher and cross-role denials, reset/revocation, both role cookies, disabled legacy routes, refresh/device change, midnight/admin closure, pagination and reports.
- [ ] Accessibility checks: labels, keyboard/dialog focus, status announcements, contrast and touch targets; loading/offline/timeout states verified.
- [ ] CI runs install from lockfile, lint, typecheck, meaningful tests and production build. Record actual runs rather than claiming checks from configuration alone.
- [ ] Deploy Node runtime + HTTPS + private Go connectivity, login restrictions, rate/body limits, sanitized logs and readiness monitoring.
- [ ] Document setup, key rotation, rollback, session revocation and contract version; complete release acceptance with the school admin.

Exit: authenticated teacher-phone and admin workflows pass on the final deployed configuration; no browser-visible shared secret; recovery/access policy accepted.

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

Create the separate frontend repository and start **F0**, then **F1**. Backend M7 acceptance is complete; real F1 auth integration can now use the published contract. Teacher integration additionally waits for M10; adopt its proposed cookie/ownership/recovery contract and confirm F0 decisions before implementing that journey.

Copy this guide as frontend root `PLAN.md`. Copy `ADMIN_AUTH_PLAN.md` and
`TEACHER_ACCESS_PLAN.md` into frontend `docs/` with their names unchanged. Fix root
plan links to `docs/...` and companion links to `../PLAN.md`; link backend-only
sources/evidence to the recorded backend repository/commit. Create frontend-specific
`AGENTS.md`, README and `.env.example`. Do not copy backend secrets. Backend M7 is
implemented; teacher APIs through M10.5 are implemented, with final M10.6 release acceptance pending. Keep F0–F6 unchecked until actually delivered.

### Progress log

| Date | Item | Result |
|---|---|---|
| 2026-11-10 | Frontend handoff drafted | Backend source reviewed; API, limitations, proposed stack, access boundaries and F0–F6 acceptance criteria documented. No frontend code installed or implemented. |

| 2026-11-11 | Authentication scope planned | Selected Go-managed admin accounts/sessions, cookie-relay frontend, M7 dependency and separate proposed auth contract. No auth code exists yet. |
| 2026-11-14 | Backend M7.1 contract finalized | Updated frontend handoff with planned cookie/CSRF/Origin/expiry contract; no frontend code or backend auth implementation. |

### Change log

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
