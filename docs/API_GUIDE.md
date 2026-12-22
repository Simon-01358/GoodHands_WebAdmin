# Goodhands API usage and DTO guide

Teacher onboarding adds three routes documented with DTOs, errors and testing
steps in [TEACHER_ONBOARDING_API.md](TEACHER_ONBOARDING_API.md).

Updated for the admin frontend on **2026-12-07** using the supplied backend contracts through M14/schema **11**. The route index includes **36 method/path combinations**, including three onboarding operations and four legacy kiosk routes disabled by default. Backend M14.4 acceptance is recorded in the onboarding plan; frontend browser/cookie-relay acceptance remains pending. Examples are illustrative; replace IDs, dates and credentials with values from your running backend.

This repository implements the admin portal. Teacher authentication, activation and owned attendance routes are included for integration context and belong to the separate teacher portal. See [frontend delivery plan](../PLAN.md).

A **DTO** (Data Transfer Object) is the shape of the JSON you send or receive.
Request DTOs describe inputs; response DTOs describe outputs. Database rows and
password hashes are not API DTOs.

## Contents

- [Getting started and authentication](#getting-started-and-authentication)
- [Route index](#route-index)
- [Response DTOs](#response-dtos)
- [Health routes](#health-routes)
- [Admin authentication](#admin-authentication)
- [Teacher onboarding](#teacher-onboarding)
- [Teacher authentication](#teacher-authentication)
- [Teacher registry](#teacher-registry)
- [Classroom registry](#classroom-registry)
- [Teacher phone attendance](#teacher-phone-attendance)
- [Admin arrival decisions](#admin-arrival-decisions)
- [Admin class recovery](#admin-class-recovery)
- [Reports](#reports)
- [Legacy kiosk routes](#legacy-kiosk-routes)
- [Complete testing workflow](#complete-testing-workflow)
- [Errors and troubleshooting](#errors-and-troubleshooting)
- [Source references and related guides](#source-references-and-related-guides)

## Getting started and authentication

### Server and accounts

The default local API base URL is `http://localhost:8080`. All business/auth routes
start with `/api/v1`; health routes do not. Your configured published port may
differ. In Postman set `baseUrl` to your actual API URL, without a trailing slash.

The server needs PostgreSQL migrated through 00011 and a provisioned runtime
role. [README setup](../README.md) explains configuration and startup. Accounts
are provisioned explicitly; startup does not automatically create any admin.

From the backend repository, using the configured operator database target:

```sh
go run ./cmd/dbtool admin create --email admin@example.com
```

Enter your private password twice at the hidden prompts. Then use the teacher
registry API to create a teacher profile and provision that teacher's login:

```sh
go run ./cmd/dbtool teacher-account create --employee-code T-001 --email teacher@example.com
```

These commands use the migration/table-owner connection, not runtime privileges.
There is no public signup or admin-list endpoint. Individual admin sessions can issue teacher invitations and teachers can activate them using the onboarding routes below; the operator CLI remains supported.
Creating a teacher profile or setting its contact email does not create a login.
See the [teacher contract](TEACHER_ACCESS_PLAN.md) and
[admin contract](ADMIN_AUTH_PLAN.md) for operator reset/revocation commands.

Login email is trimmed/lowercased and must be a conventional ASCII address, at
most 254 bytes, with a dotted domain. Teacher login email is separate from the
optional teacher profile contact email. Employee code is a stable school identifier,
not a password or a login field. The same address can have separate admin and
teacher accounts; neither account grants the other role.

New/reset passwords must contain **15–128 Unicode characters**, be valid UTF-8,
use at most 512 bytes and contain no control characters. Passwords are not trimmed:
spaces count. `<YOUR_PRIVATE_PASSWORD>` below is a placeholder, not a seeded account
password. Never publish real credentials with this guide or a Postman collection.

### Choose one authentication mode

| Mode used below | What to send |
|---|---|
| Public | No authentication required. Login still requires the configured Origin. |
| Admin read | Exactly the admin session cookie, or only `X-Admin-Key` for controlled scripts. |
| Admin mutation | Admin session cookie + exact `Origin` + its `X-CSRF-Token`; alternatively only `X-Admin-Key`. |
| Teacher read | Exactly the teacher session cookie. No API key or Authorization header. |
| Teacher mutation | Teacher session cookie + exact `Origin` + its `X-CSRF-Token`. |
| Kiosk | No application authentication, only when explicitly enabled; restrict deployment access. |

For a session-authenticated mutation, the headers look like:

```http
Content-Type: application/json
Origin: http://localhost:3000
X-CSRF-Token: <csrf_token from this role's login or me response>
Cookie: <this role's session cookie, normally managed by Postman/browser>
```

Use `Content-Type: application/json` whenever sending a JSON body, including `{}`.
For bodyless requests omit the body. Login requires `Origin` and JSON, but no
existing session or CSRF proof. GET requests do not require Origin/CSRF.

The Origin must exactly equal the configured `ADMIN_AUTH_ORIGIN` or
`TEACHER_AUTH_ORIGIN` (these match in this application). In the local template it
is `http://localhost:3000`, **not** the Go API URL. Do not add a trailing slash.
Forwarding headers and Referer are not substitutes for Origin.

| Role | Local insecure-loopback cookie | Secure HTTPS cookie |
|---|---|---|
| Admin | `goodhands_admin_dev` | `__Host-goodhands_admin` |
| Teacher | `goodhands_teacher_dev` | `__Host-goodhands_teacher` |

Cookies are HttpOnly, host-only, Path `/`, SameSite=Lax; HTTPS mode adds Secure.
The bearer is set through `Set-Cookie`, never returned in JSON. Do not put the
CSRF proof in a Bearer Authorization header: it is not a login credential.

Do not send both roles' cookies, cookie + API key, duplicate cookies or the wrong
cookie mode. Mixed/foreign credentials fail even if one credential is valid.
API keys do not work on either role's `/auth/*` routes or any teacher phone route.
Do not send client actor headers; the server derives audit actors.

In Postman import both [collections](../postman/README.md), use private environment
credentials and allow the cookie jar to store login cookies. Before switching
roles on the same host, log out/clear the other role's cookies. For simultaneous
direct testing, use `localhost:8080` for one role and `127.0.0.1:8080` for the other,
with the same configured Origin, as explained in the Postman guide. A future
same-origin frontend must relay only the appropriate role cookie to Go.

Both roles default to an 8-hour absolute and 30-minute idle session lifetime,
configurable separately. Successful activity can renew idle activity; it cannot
extend absolute expiry. `me` does not rotate the bearer. Login issues a fresh
session. Password change revokes all sessions for that account and clears the
current role cookie. Logout revokes the current session only.

### JSON, dates and list conventions

- Successful responses are plain JSON objects or arrays, without a `data` wrapper.
  `204 No Content` has no JSON body; do not try to parse one.
- Auth, protected admin/business and teacher responses use `Cache-Control: no-store`.
  Keep identity/CSRF/attendance data private; clear the relevant client state on 401.
- UUID values identify resources. Use IDs actually returned by the API. A teacher
  UUID, arrival UUID and class UUID are different resources and are not interchangeable.
- Dates use `YYYY-MM-DD`; timestamps are RFC 3339 strings, for example
  `2026-11-24T02:00:00Z`, possibly with fractional seconds. Use `SCHOOL_TZ` for
  attendance dates. The server chooses attendance dates and mutation timestamps.
- `?` in the DTO definitions below means a field can be **omitted**. `| null`
  means the field is present and may be JSON `null`. Missing and null are different.
- Empty lists return `[]`. Teacher list/history and the admin classroom list are
  bounded arrays without totals, cursors or pagination envelopes. Only those
  endpoints support limit/offset.
- Teacher auth/owned attendance and admin recovery closure have a **4096-byte**
  request-body limit. JSON bodies on those teacher routes and recovery closure
  reject unknown, duplicate or incorrectly cased fields, non-object values,
  extra JSON values and invalid UTF-8. Bodyless teacher operations accept no body
  or exactly an empty JSON object (surrounding JSON whitespace is allowed), not a
  whitespace-only body. Teacher-owned attendance rejects all query parameters.
- Existing admin auth JSON rejects unknown fields, but does not have the teacher
  parser's duplicate-key guarantees. Registry/legacy/admin-arrival handlers use
  their existing binders. Send only documented fields everywhere; no blanket
  strict-parser guarantee is made for those older handlers. Extra identity/time
  fields are rejected on strict teacher routes rather than changing the actor/time.

## Route index

Each row links to request, response and behavior details. `{id}` is a path UUID.

| Method | Path | Access | Success DTO |
|---|---|---|---|
| GET | [`/live`](#live) | Public | 200 status object |
| GET | [`/ready`](#ready) | Public | 200/503 status object |
| GET | [`/health`](#health) | Public | 200/503 status/database object |
| POST | [`/api/v1/auth/login`](#admin-login) | Public + Origin | 200 AdminSessionView |
| GET | [`/api/v1/auth/me`](#admin-me) | Admin session only | 200 AdminSessionView |
| POST | [`/api/v1/auth/logout`](#admin-logout) | Admin session mutation | 204 empty |
| POST | [`/api/v1/auth/password`](#admin-password) | Admin session mutation | 204 empty |
| GET | [`/api/v1/admin/teachers/{id}/login-status`](#teacher-onboarding) | Individual admin session | 200 TeacherLoginStatus |
| POST | [`/api/v1/admin/teachers/{id}/invitations`](#teacher-onboarding) | Individual admin session + Origin + CSRF | 201 TeacherInvitation |
| POST | [`/api/v1/teacher/auth/activate`](#teacher-onboarding) | Exact teacher Origin, no credentials | 204 empty |
| POST | [`/api/v1/teacher/auth/login`](#teacher-login) | Public + Origin | 200 TeacherSessionView |
| GET | [`/api/v1/teacher/auth/me`](#teacher-me) | Teacher read | 200 TeacherSessionView |
| POST | [`/api/v1/teacher/auth/logout`](#teacher-logout) | Teacher mutation | 204 empty |
| POST | [`/api/v1/teacher/auth/password`](#teacher-password) | Teacher mutation | 204 empty |
| POST | [`/api/v1/teachers`](#create-teacher) | Admin mutation | 201 TeacherResponse |
| GET | [`/api/v1/teachers`](#list-teachers) | Admin read | 200 TeacherResponse[] |
| GET | [`/api/v1/teachers/{id}`](#get-teacher) | Admin read | 200 TeacherResponse |
| PATCH | [`/api/v1/teachers/{id}`](#teacher-active) | Admin mutation | 200 TeacherResponse |
| POST | [`/api/v1/admin/classrooms`](#create-classroom) | Admin mutation | 201 ClassroomResponse |
| GET | [`/api/v1/admin/classrooms`](#list-classrooms) | Admin read | 200 ClassroomResponse[] |
| GET | [`/api/v1/admin/classrooms/{id}`](#get-classroom) | Admin read | 200 ClassroomResponse |
| PATCH | [`/api/v1/admin/classrooms/{id}`](#update-classroom) | Admin mutation | 200 ClassroomResponse |
| DELETE | [`/api/v1/admin/classrooms/{id}`](#delete-classroom) | Admin mutation | 204 empty body |
| GET | [`/api/v1/teacher/classrooms`](#teacher-classrooms) | Teacher read | 200 ClassroomResponse[] |
| GET | [`/api/v1/teacher/attendance/current`](#teacher-current) | Teacher read | 200 TeacherCurrentView |
| POST | [`/api/v1/teacher/attendance/arrivals`](#teacher-arrival) | Teacher mutation | 200 ArrivalResponse |
| POST | [`/api/v1/teacher/attendance/sessions`](#teacher-start) | Teacher mutation | 201 SessionResponse |
| POST | [`/api/v1/teacher/attendance/sessions/{id}/end`](#teacher-end) | Teacher mutation | 200 SessionResponse |
| GET | [`/api/v1/admin/arrivals`](#admin-arrivals) | Admin read | 200 ArrivalResponse[] |
| POST | [`/api/v1/admin/arrivals/{id}/confirm`](#confirm-arrival) | Admin mutation | 200 ArrivalResponse |
| POST | [`/api/v1/admin/arrivals/{id}/reject`](#reject-arrival) | Admin mutation | 200 ArrivalResponse |
| POST | [`/api/v1/admin/sessions/{id}/end`](#admin-end) | Admin mutation | 200 SessionResponse |
| GET | [`/api/v1/attendance/daily`](#daily-report) | Admin read | 200 DailyAttendanceResponse[] |
| GET | [`/api/v1/attendance/teachers/{id}`](#teacher-history) | Admin read | 200 DailyAttendanceResponse[] |
| POST | [`/api/v1/attendance/arrivals`](#kiosk-arrival) | Kiosk opt-in | 200 ArrivalResponse |
| GET | [`/api/v1/attendance/arrivals/{id}`](#kiosk-status) | Kiosk opt-in | 200 ArrivalResponse |
| POST | [`/api/v1/attendance/sessions`](#kiosk-start) | Kiosk opt-in | 201 SessionResponse |
| POST | [`/api/v1/attendance/sessions/{id}/end`](#kiosk-end) | Kiosk opt-in | 200 SessionResponse |

## Response DTOs

These TypeScript definitions describe the JSON wire format; dates/timestamps
remain strings until your client parses them. They are documentation, not a
generated or installed client library. Field names match the Go response DTOs.

### AdminSessionView and TeacherSessionView

```ts
type UUID = string;
type DateOnly = string;  // YYYY-MM-DD
type Timestamp = string; // RFC 3339
type AttendanceStatus = "pending" | "confirmed" | "rejected";

interface AdminIdentity {
  id: UUID;
  email: string;
  active: boolean;
}
interface AdminSessionView {
  admin: AdminIdentity;
  expires_at: Timestamp;
  csrf_token: string;
}
interface TeacherIdentity {
  id: UUID;             // teacher UUID, not a login-session UUID
  employee_code: string;
  email: string;        // login email, not profile contact email
  first_name: string;
  last_name?: string;   // omitted if absent
  active: boolean;
}
interface TeacherSessionView {
  teacher: TeacherIdentity;
  expires_at: Timestamp;
  csrf_token: string;
}
```

Admin example:

```json
{
  "admin": {
    "id": "11111111-1111-4111-8111-111111111111",
    "email": "admin@example.com",
    "active": true
  },
  "expires_at": "2026-11-24T10:00:00Z",
  "csrf_token": "<server-generated CSRF proof>"
}
```

Teacher example:

```json
{
  "teacher": {
    "id": "22222222-2222-4222-8222-222222222222",
    "employee_code": "T-001",
    "email": "teacher@example.com",
    "first_name": "Anousone",
    "last_name": "Phomma",
    "active": true
  },
  "expires_at": "2026-11-24T10:00:00Z",
  "csrf_token": "<server-generated CSRF proof>"
}
```

Save the returned CSRF proof for that role's mutations. The actual proof is a
43-character value; the placeholders above cannot authenticate a real request.
No password, hash, session ID or bearer is included in these JSON objects.

### TeacherResponse

```ts
interface TeacherResponse {
  id: UUID;
  employee_code: string;
  first_name: string;
  last_name: string | null; // always present, unlike TeacherIdentity.last_name
  full_name: string;
  date_of_birth?: DateOnly;
  email?: string;          // optional profile contact email
  phone?: string;
  active: boolean;
  created_at: Timestamp;
  updated_at: Timestamp;
}
```

```json
{
  "id": "22222222-2222-4222-8222-222222222222",
  "employee_code": "T-001",
  "first_name": "Anousone",
  "last_name": "Phomma",
  "full_name": "Anousone Phomma",
  "date_of_birth": "1990-05-10",
  "email": "contact@example.com",
  "phone": "+8562012345678",
  "active": true,
  "created_at": "2026-11-24T01:00:00Z",
  "updated_at": "2026-11-24T01:00:00Z"
}
```

Without optional profile information, `last_name` is null and date_of_birth,
email and phone are omitted. Full name is derived from the name parts.

### ArrivalResponse

```ts
interface ArrivalResponse {
  id: UUID;
  teacher_id: UUID;
  attendance_date: DateOnly;
  arrived_at: Timestamp;
  status: AttendanceStatus;
  confirmed_by?: string;
  confirmed_at?: Timestamp;
  rejected_by?: string;
  rejected_at?: Timestamp;
  reject_reason?: string;
}
```

Pending example:

```json
{
  "id": "33333333-3333-4333-8333-333333333333",
  "teacher_id": "22222222-2222-4222-8222-222222222222",
  "attendance_date": "2026-11-24",
  "arrived_at": "2026-11-24T02:00:00Z",
  "status": "pending"
}
```

A confirmed response adds `confirmed_by` (for example `admin:<admin UUID>` or
`admin-api-key`) and `confirmed_at`. A rejected response adds `rejected_by`,
`rejected_at` and `reject_reason`. Absent metadata is omitted, not null. Re-requesting
a rejected arrival clears rejection metadata. This DTO does not expose
`left_school_at`; the report DTO does.

### SessionResponse

This represents a **teaching class**, not an authentication session.

```ts
interface SessionResponse {
  id: UUID;
  teacher_id: UUID;
  classroom_id?: UUID; // present for registry-linked classes
  attendance_date: DateOnly;
  room: string;
  subject: string | null;
  started_at: Timestamp;
  ended_at: Timestamp | null;
}
```

```json
{
  "id": "44444444-4444-4444-8444-444444444444",
  "teacher_id": "22222222-2222-4222-8222-222222222222",
  "classroom_id": "55555555-5555-4555-8555-555555555555",
  "attendance_date": "2026-11-24",
  "room": "A-101",
  "subject": "Mathematics",
  "started_at": "2026-11-24T02:10:00Z",
  "ended_at": null
}
```

After a successful end, `ended_at` contains the server's closure timestamp. `room`
is the classroom code snapshot taken at start, so later renaming a classroom does
not rewrite history. Legacy free-text classes may omit `classroom_id`. The class's
original attendance_date and started_at remain unchanged.

### ClassroomResponse

```ts
interface ClassroomResponse {
  id: UUID;
  code: string;
  name: string | null;
  active: boolean;
  created_at: Timestamp;
  updated_at: Timestamp;
}
```

Use `id` as the dropdown value and show `name ?? code` (or both) as the label.
Only active classrooms are returned to teachers.

### TeacherCurrentView

```ts
interface TeacherCurrentView {
  school_date: DateOnly;
  school_timezone: string;
  server_time: Timestamp;
  arrival: ArrivalResponse | null;
  open_session: SessionResponse | null;
}
```

Example before requesting today's arrival:

```json
{
  "school_date": "2026-11-24",
  "school_timezone": "Asia/Vientiane",
  "server_time": "2026-11-24T02:00:00Z",
  "arrival": null,
  "open_session": null
}
```

When present, `arrival` contains today's ArrivalResponse and `open_session`
contains the teacher's open SessionResponse, **even from a prior day**. These
fields are always present and nullable. Use this GET for refresh/device recovery
and polling; it does not submit/re-submit an arrival.

### DailyAttendanceResponse

Both daily report and teacher history return arrays of this same DTO.

```ts
interface DailyAttendanceResponse {
  attendance_date: DateOnly;
  teacher_id: UUID;
  employee_code: string;
  full_name: string;
  arrival_status: AttendanceStatus | null;
  arrived_at: Timestamp | null;
  confirmed_by: string | null;
  confirmed_at: Timestamp | null;
  left_school_at: Timestamp | null;
  first_session_started_at: Timestamp | null;
  last_session_ended_at: Timestamp | null;
  sessions_count: number;     // integer, includes open classes
  total_room_minutes: number; // integer aggregate
  open_session_id: UUID | null;
  stale_open: boolean;
}
```

Daily array example with one absent teacher:

```json
[
  {
    "attendance_date": "2026-11-24",
    "teacher_id": "22222222-2222-4222-8222-222222222222",
    "employee_code": "T-001",
    "full_name": "Anousone Phomma",
    "arrival_status": null,
    "arrived_at": null,
    "confirmed_by": null,
    "confirmed_at": null,
    "left_school_at": null,
    "first_session_started_at": null,
    "last_session_ended_at": null,
    "sessions_count": 0,
    "total_room_minutes": 0,
    "open_session_id": null,
    "stale_open": false
  }
]
```

All report fields are present. `sessions_count` counts class rows; completed
classes contribute duration only on confirmed arrival days. Open classes add no
minutes. `stale_open` means an open class started strictly more than eight hours
ago on that report row; it is not automatically closed. There is no API in this
release to mark departure from school or populate `left_school_at`.

## Health routes

<a id="live"></a>

### GET /live

Access: public. Request: no body, path parameters or query parameters needed.
Checks whether the API process responds; does not check PostgreSQL.

```json
{"status":"ok"}
```

Success: **200**.

<a id="ready"></a>

### GET /ready

Access: public. Request: no body. Checks required schema 11, expected schema objects,
constraints/indexes/trigger, projections and runtime read permissions within two
seconds. It never runs migrations or provisions permissions.

```json
{"status":"ready"}
```

Success: **200**. Failure: **503** with `{"status":"not_ready"}`. This probe uses
a status object rather than the normal error envelope. DB ping alone is insufficient.

<a id="health"></a>

### GET /health

Access: public. Request: no body. Legacy database-connectivity check.

```json
{"status":"ok","database":"up"}
```

Success: **200**. Database failure: **503** with
`{"status":"degraded","database":"down"}`. Prefer `/ready` for routing traffic
because `/health` does not validate schema/grants.

## Admin authentication

These endpoints reject API keys and teacher cookies. Admin session mutations
require the admin cookie, Origin and the admin CSRF proof.

<a id="admin-login"></a>

### POST /api/v1/auth/login

Purpose: log in an existing operator-provisioned admin. Access: public + exact
Origin; no existing cookie or CSRF proof required.

Request DTO (`AdminLogin`):

```json
{"email":"admin@example.com","password":"<YOUR_PRIVATE_PASSWORD>"}
```

Both fields are strings. Success: **200 AdminSessionView** and admin `Set-Cookie`.
Use its `csrf_token` for later admin mutations. Wrong email/password or inactive
account: **401 INVALID_CREDENTIALS**; rate limit: **429 RATE_LIMITED** with Retry-After.

<a id="admin-me"></a>

### GET /api/v1/auth/me

Purpose: restore admin identity/CSRF after refresh. Access: admin session only.
Request: no body. Success: **200 AdminSessionView**. Invalid/expired/revoked session:
**401 UNAUTHORIZED**. This does not return a list of admins.

<a id="admin-logout"></a>

### POST /api/v1/auth/logout

Purpose: revoke the current admin login session. Access: admin session mutation.
Request: no body. Success: **204**, no response DTO, with cookie deletion.
Expired/invalid sessions can return **401** and a cookie-deletion header; do not
assume a repeated logout must return 204.

<a id="admin-password"></a>

### POST /api/v1/auth/password

Access: admin session mutation. Request DTO (`AdminPassword`):

```json
{
  "current_password":"<YOUR_CURRENT_PRIVATE_PASSWORD>",
  "new_password":"<YOUR_NEW_PRIVATE_PASSWORD>"
}
```

Both fields are strings; the new password follows the policy above. Success:
**204**, no body. All that admin's sessions are revoked, including the caller,
and its cookie is cleared. Log in again with the new password. Wrong current
password: **401 INVALID_CREDENTIALS**; invalid new password: **400 VALIDATION_ERROR**.

<a id="teacher-onboarding"></a>

## Teacher onboarding

These operations are implemented under M14. Admin operations require an individual admin session; API keys are rejected. Profile contact email and login email are separate. An admin may save a profile without setting up login.

| Method/path | Input | Success |
|---|---|---|
| GET `/api/v1/admin/teachers/{id}/login-status` | Admin cookie; teacher UUID | 200 TeacherLoginStatus |
| POST `/api/v1/admin/teachers/{id}/invitations` | Admin cookie, exact admin Origin, CSRF; `{ "login_email": "teacher@example.com" }` | 201 TeacherInvitation |
| POST `/api/v1/teacher/auth/activate` | Exact teacher Origin; `{ "token": "…", "password": "…" }`; no cookies, API key or Authorization | 204 empty; no login cookie |

```ts
interface TeacherLoginStatus {
  status: "unconfigured" | "pending" | "expired" | "configured";
}
interface TeacherInvitation {
  setup_url: string;
  expires_at: Timestamp;
}
```

Issuance replaces the previous invitation; default lifetime is 24 hours. Show the returned URL once for private sharing, without saving it to logs, analytics or persistent browser storage. The configured teacher portal URL contains `#token=...`. That portal reads the fragment into memory, removes it from the address bar and activates only after explicit password confirmation. Opening the page must never consume an invitation. Successful activation returns to normal teacher login.

Bodies are strict JSON up to 4096 bytes; responses are no-store. Unknown/malformed teacher IDs return 404 TEACHER_NOT_FOUND; inactive teachers return 409 TEACHER_INACTIVE; existing credentials return 409 TEACHER_LOGIN_CONFIGURED; reserved login email returns 409 LOGIN_EMAIL_IN_USE. Unknown, expired, replaced or consumed tokens all return 400 INVITATION_INVALID. Validation, authorization, CSRF, payload and rate-limit errors retain their documented status codes. Respect Retry-After; do not automatically replay mutations.

See [onboarding API and testing](TEACHER_ONBOARDING_API.md) for validation policy, limits and the complete acceptance sequence. Existing credentials use operator recovery rather than issuing another invitation.

## Teacher authentication

Teacher accounts require an active teacher profile and credentials established through invitation activation or operator provisioning.
These endpoints reject admin cookies, API keys and any Authorization header.

<a id="teacher-login"></a>

### POST /api/v1/teacher/auth/login

Access: public + exact Origin; no previous cookie or CSRF proof required.
Request DTO (`TeacherLogin`):

```json
{"email":"teacher@example.com","password":"<YOUR_PRIVATE_PASSWORD>"}
```

Required nonempty string fields. Use login email, not employee code or a profile
contact email that has not been provisioned for login. Success: **200
TeacherSessionView** and teacher `Set-Cookie`. Wrong credentials or inactive teacher:
**401 INVALID_CREDENTIALS**. Malformed/unknown/duplicate fields: **400**. Login
throttling: **429 RATE_LIMITED**, with Retry-After.

<a id="teacher-me"></a>

### GET /api/v1/teacher/auth/me

Access: teacher read. Request: no body. Success: **200 TeacherSessionView**.
Invalid/expired/revoked/inactive access: **401 UNAUTHORIZED**. Use its CSRF proof
for teacher mutations; use attendance/current separately for attendance state.

<a id="teacher-logout"></a>

### POST /api/v1/teacher/auth/logout

Access: teacher mutation. Request: no body, or JSON `{}`. Success: **204**, no body,
and teacher cookie deletion. Revokes only this login session. An expired/invalid
session can return **401** and cookie deletion when supplied with valid Origin.

<a id="teacher-password"></a>

### POST /api/v1/teacher/auth/password

Access: teacher mutation. Request DTO (`TeacherPassword`):

```json
{
  "current_password":"<YOUR_CURRENT_PRIVATE_PASSWORD>",
  "new_password":"<YOUR_NEW_PRIVATE_PASSWORD>"
}
```

Required nonempty strings. Success: **204**, no body, all of this teacher's login
sessions revoked and current teacher cookie deleted. Log in again. This does not
end an open teaching class; after login recover it through attendance/current.
Wrong current password: **401 INVALID_CREDENTIALS**; invalid new password: **400**.

## Teacher registry

These are admin operations, including reads. Teacher login does not authorize
registry access. The profile's optional `email` is a contact field, not login
email. No profile-edit or teacher DELETE route exists; login provisioning uses the separate invitation operations.

<a id="create-teacher"></a>

### POST /api/v1/teachers

Access: admin mutation. Request DTO (`CreateTeacherRequest`):

```json
{
  "employee_code":"T-001",
  "first_name":"Anousone",
  "last_name":"Phomma",
  "date_of_birth":"1990-05-10",
  "email":"contact@example.com",
  "phone":"+8562012345678"
}
```

| Field | Type | Required | Rules |
|---|---|---|---|
| employee_code | string | Yes | Trimmed/uppercased; 1–32 ASCII characters from A–Z, 0–9, dot, underscore, hyphen; unique. |
| first_name | string | Yes | Trimmed, 1–60 Unicode characters. |
| last_name | string or null | No | Trimmed, at most 60 characters; blank becomes absent. |
| date_of_birth | date string or null | No | Real YYYY-MM-DD before the current UTC date; blank becomes absent. |
| email | string or null | No | Contact email, trimmed, valid basic email format, at most 254 characters; unique ignoring case. |
| phone | string or null | No | Trimmed, 5–30 characters when nonblank; no telephone-format enforcement. |

Only employee_code and first_name are needed for a minimal request. Optional
text blanks become absent. Success: **201 TeacherResponse**, with `active: true`.
Save its `id` as teacherId. Then offer invitation-based login setup, or use the supported operator CLI.
Duplicate employee code: **409 DUPLICATE_EMPLOYEE_CODE**; duplicate contact email:
**409 EMAIL_IN_USE**; invalid fields: **400 VALIDATION_ERROR**.

<a id="list-teachers"></a>

### GET /api/v1/teachers

Access: admin read. Request: no body. Example:

```http
GET /api/v1/teachers?active=true&limit=50&offset=0
```

| Query field | Default | Meaning |
|---|---|---|
| active | All teachers | `true` returns active only; omitted/empty/`all` returns all. `false` is invalid, not inactive-only. |
| limit | 50 | Integer 1–100. |
| offset | 0 | Nonnegative integer. |

Success: **200 TeacherResponse[]**, ordered by employee code. Empty result: `[]`.
For the next page increase offset by your limit. There is no total count/search
parameter. Invalid pagination/filter: **400 VALIDATION_ERROR**.

<a id="get-teacher"></a>

### GET /api/v1/teachers/{id}

Access: admin read. Path: teacher UUID. Request: no body or required query.
Success: **200 TeacherResponse**, including inactive profiles. Missing/malformed
teacher ID: **404 TEACHER_NOT_FOUND**. This response does not expose login credentials.

<a id="teacher-active"></a>

### PATCH /api/v1/teachers/{id}

Access: admin mutation. Path: teacher UUID. Request DTO (`UpdateTeacherRequest`):

```json
{"active":false}
```

`active` is a required boolean, not a string. Use true to reactivate. Success:
**200 TeacherResponse** with the stored flag. This route changes activity only;
it does not edit names, code, contact information or login email.

Activity writes revoke existing teacher sessions and advance account version,
including reactivation/same-value writes. History remains. Existing classes are
not auto-closed; an admin can close an inactive teacher's class using recovery.
Reactivation allows a fresh login but does not restore revoked sessions.

## Classroom registry

Classrooms represent physical teaching rooms. Subjects remain optional text on
each class session and are not classroom records. Admins create, rename and
activate/deactivate rooms; teachers select an active room by UUID.

Classroom codes are trimmed, uppercased and contain 1–32 ASCII letters, digits,
dot, underscore or hyphen. Names are optional, trimmed and at most 100 Unicode
characters. Codes are unique. Unused classrooms can be deleted; rooms referenced
by any class session must be deactivated to preserve history.

<a id="create-classroom"></a>

### POST /api/v1/admin/classrooms

Access: admin mutation. Request:

```json
{"code":"A-101","name":"Main building, room 101"}
```

`code` is required. `name` is optional string/null; blank becomes null. Success:
**201 ClassroomResponse** with `active: true`. Duplicate code: **409
DUPLICATE_CLASSROOM_CODE**.

<a id="list-classrooms"></a>

### GET /api/v1/admin/classrooms

Access: admin read. Optional `active=true|false|all` (default `all`), `limit`
(default 50, 1–100) and nonnegative `offset`. Success: **200
ClassroomResponse[]**, ordered by code then ID.

<a id="get-classroom"></a>

### GET /api/v1/admin/classrooms/{id}

Access: admin read. Success: **200 ClassroomResponse**, including inactive rooms.
Unknown or malformed ID: **404 CLASSROOM_NOT_FOUND**.

<a id="update-classroom"></a>

### PATCH /api/v1/admin/classrooms/{id}

Access: admin mutation. Supply one or more fields:

```json
{"code":"A-102","name":"Renovated room","active":true}
```

Omitted fields stay unchanged. Use a blank `name` string to clear the optional
name. Success: **200 ClassroomResponse**. Unknown/malformed ID: **404
CLASSROOM_NOT_FOUND**; conflicting code: **409 DUPLICATE_CLASSROOM_CODE**.
Changing a code affects future starts only; existing SessionResponse `room`
snapshots remain unchanged.

<a id="delete-classroom"></a>

### DELETE /api/v1/admin/classrooms/{id}

Access: admin mutation. An unused active or inactive room returns **204** with an
empty body. Any class session reference, open or completed, returns **409
CLASSROOM_IN_USE**; deactivate the room instead. Unknown, malformed or previously
deleted ID returns **404 CLASSROOM_NOT_FOUND**. Session rows and their room-code
snapshots are never removed or rewritten.

<a id="teacher-classrooms"></a>

### GET /api/v1/teacher/classrooms

Access: teacher read. No body or query parameters. Success: **200
ClassroomResponse[]** containing active classrooms only, ordered by code. Use this
response to populate the frontend dropdown and submit the selected `id` as
`classroom_id`. Refetch after login/page resume so deactivated rooms disappear.

## Teacher phone attendance

All identity comes from the teacher session; never send employee_code, teacher_id,
date, timestamp or actor. All query parameters are rejected. Use the dedicated
teacher cookie and the correct Origin/CSRF proof on every POST.

<a id="teacher-current"></a>

### GET /api/v1/teacher/attendance/current

Access: teacher read. Request: no body, no query or path parameters.
Success: **200 TeacherCurrentView**. This is the recovery/read endpoint: call on
login, page refresh, focus/resume, after a mutation or an ambiguous network result.
Poll while waiting for approval (for example every ten seconds).

`arrival` is null if no arrival exists today; `open_session` may refer to a
previous-day class even when today's arrival is null. It returns only the caller's
state. Missing/expired/revoked/inactive session: **401 UNAUTHORIZED**.

<a id="teacher-arrival"></a>

### POST /api/v1/teacher/attendance/arrivals

Access: teacher mutation. Request: no body, or JSON `{}`.
Success: **200 ArrivalResponse**, including the first request. The server chooses
teacher, school-local date and arrival time.

- No arrival today: creates pending arrival and audit.
- Pending/confirmed retry: returns the same row without a new arrival/audit.
- Rejected re-request: same arrival ID, reset to pending with refreshed arrival
  time and cleared decision metadata; a CORRECT audit snapshot is appended.

Save `id` as arrivalId for the admin approval workflow. Do not poll this POST:
it changes rejected state. Poll attendance/current instead.

<a id="teacher-start"></a>

### POST /api/v1/teacher/attendance/sessions

Access: teacher mutation. Request DTO (handler-local owned class input):

```json
{"classroom_id":"55555555-5555-4555-8555-555555555555","subject":"Mathematics"}
```

| Field | Type | Required | Rules |
|---|---|---|---|
| classroom_id | UUID string | Yes for frontend clients | Must identify an active classroom returned by teacher/classrooms. |
| subject | string or null | No | Trimmed, at most 200 characters; blank/omitted/null becomes null. |

Success: **201 SessionResponse** with ended_at null. Save its `id` as the class ID.
The teacher must be active, today's arrival must be confirmed, and no open class
may exist, including one from a previous day. Multiple completed classes per day
are allowed. No arrival: **409 ARRIVAL_REQUIRED**; pending/rejected: **409
ARRIVAL_NOT_CONFIRMED**; an open class already exists: **409 SESSION_OPEN_EXISTS**.
Concurrent start requests cannot create multiple open classes.
Unknown/malformed classroom: **404 CLASSROOM_NOT_FOUND**; a classroom deactivated
after the dropdown was loaded: **409 CLASSROOM_INACTIVE**. Refetch the dropdown in
either case. The route temporarily accepts legacy `room` instead of
`classroom_id`, but new frontends must use the registry ID and must never send both.

<a id="teacher-end"></a>

### POST /api/v1/teacher/attendance/sessions/{id}/end

Access: teacher mutation. Path: the caller's class UUID. Request: no body, or JSON
`{}`. Success: **200 SessionResponse** with ended_at set to the server time.

An active authenticated teacher can close their own previous-day class without
requesting today's arrival. Missing, malformed or another teacher's class ID:
**404 SESSION_NOT_FOUND**, without disclosing ownership. Own already-ended class:
**409 SESSION_ALREADY_ENDED**. Deactivated teachers cannot authenticate to do this;
use admin recovery closure instead. Refetch current state after success or timeout.

## Admin arrival decisions

Use admin authentication, never the teacher's cookie or CSRF proof. School staff
must verify physical arrival before confirming; successful phone login does not
prove that a teacher is on campus.

<a id="admin-arrivals"></a>

### GET /api/v1/admin/arrivals

Access: admin read. Request: no body. Example:

```http
GET /api/v1/admin/arrivals?date=2026-11-24&status=pending
```

| Query field | Default | Rules |
|---|---|---|
| date | SCHOOL_TZ today | Real YYYY-MM-DD. |
| status | pending | One of pending, confirmed, rejected. |

Success: **200 ArrivalResponse[]**, ordered by arrived_at then ID. This is an
arrival queue, not the entire teacher roster; absent teachers have no arrival row.
No limit/offset contract or all-status filter is implemented on this endpoint.
Use an arrival row's `id` in confirm/reject requests.

<a id="confirm-arrival"></a>

### POST /api/v1/admin/arrivals/{id}/confirm

Access: admin mutation. Path: arrival UUID, not teacher UUID. Request: no body.
Success: **200 ArrivalResponse** with confirmed status, confirmed_by/confirmed_at.
Only pending rows can transition. Missing/malformed ID: **404 ARRIVAL_NOT_FOUND**;
already confirmed: **409 ARRIVAL_ALREADY_CONFIRMED**; rejected: **409 ARRIVAL_NOT_PENDING**.

The server chooses the actor: `admin:<admin UUID>` for a session or `admin-api-key`
for a key. You cannot set confirmed_by/confirmed_at in the request. Decision and
audit commit together. Confirmation does not automatically start a class.

<a id="reject-arrival"></a>

### POST /api/v1/admin/arrivals/{id}/reject

Access: admin mutation. Path: arrival UUID. Request DTO (`RejectArrivalRequest`):

```json
{"reason":"Teacher has not arrived at school yet."}
```

`reason` is required, trimmed, 1–1000 Unicode characters. Success: **200
ArrivalResponse** with rejected status/rejected_by/rejected_at/reject_reason.
Only pending rows can transition; other states return **409 ARRIVAL_NOT_PENDING**.
The teacher can later re-request the same day's arrival. No undo-confirm/correction
endpoint exists in this release.

## Admin class recovery

<a id="admin-end"></a>

### POST /api/v1/admin/sessions/{id}/end

Purpose: close an open class when the teacher cannot, including an inactive
teacher's class or a class left open overnight. Access: admin mutation. Path:
class UUID obtained from a report's open_session_id or other trusted current state.
Request DTO (handler-local recovery input):

```json
{"reason":"Teacher was deactivated before closing this class."}
```

`reason` is required, trimmed, 1–1000 Unicode characters. Strict JSON and 4 KiB
body limit apply. Success: **200 SessionResponse** with ended_at set to the
current server time. It does not reactivate the teacher, create today's arrival
or backdate the closure. CLOSE audit stores trusted admin actor, reason and
old/new snapshots in the same transaction. Audit failure rolls back the closure.

Missing/malformed class ID: **404 SESSION_NOT_FOUND**; already ended: **409
SESSION_ALREADY_ENDED**. Audit metadata is not added to SessionResponse and no
audit-read API exists. API-key compatibility is available with no cookie.

## Reports

These routes require admin authentication, even when requesting one teacher's
history. A teacher session cannot read other teachers or these reports.

<a id="daily-report"></a>

### GET /api/v1/attendance/daily

Access: admin read. Request: no body. Example:

```http
GET /api/v1/attendance/daily?date=2026-11-24
```

`date` is optional and defaults to SCHOOL_TZ today; if supplied, it must be a real
YYYY-MM-DD. Success: **200 DailyAttendanceResponse[]**, ordered by employee code.
The report includes the **currently active roster**, even when querying a past
date. Absent teachers have null arrival/session fields, zero totals and false
stale_open. Inactive teachers are omitted; use their history to retrieve recorded
days/open class IDs for recovery. This route is not paginated.

<a id="teacher-history"></a>

### GET /api/v1/attendance/teachers/{id}

Access: admin read. Path: teacher UUID. Request: no body. Example:

```http
GET /api/v1/attendance/teachers/22222222-2222-4222-8222-222222222222?from=2026-11-01&to=2026-11-24&limit=50&offset=0
```

| Query field | Required/default | Rules |
|---|---|---|
| from | Required | Real YYYY-MM-DD inclusive start. |
| to | Required | Real YYYY-MM-DD inclusive end; on/after from; at most 366 inclusive calendar days. |
| limit | 50 | Integer 1–100. |
| offset | 0 | Nonnegative integer. |

Success: **200 DailyAttendanceResponse[]**, ordered by attendance_date ascending,
with pagination applied after date filtering. Inactive teacher history remains
available. Only dates with recorded arrival rows appear; missing days are not
generated as absent rows. Existing teacher with no rows: `[]`. Unknown/malformed
teacher ID with valid query: **404 TEACHER_NOT_FOUND**. Invalid date/range/page: **400**.

### GET /api/v1/attendance/teachers/{id}/classes

Added 2026-12-22 in the Go repository. Admin read; required, single `from` and
`to` filters select 1–366 inclusive school dates. Other filters, including
pagination, are rejected. Inactive teachers remain included.

Returns a single snapshot with `teacher_id`, `employee_code`, `full_name`, `from`,
`to`, `generated_at`, `recorded_days`, `total_room_minutes`, and `classes`.
Each class is a SessionResponse with `arrival_status` and `credited_minutes`.
Class order is attendance date, start time, UUID. Room values are historical
snapshots; subjects are optional free text. Empty reports contain `classes: []`.
The endpoint rejects periods over 10,000 classes with 400 rather than returning
partial data. Unknown or malformed teacher UUIDs return 404.

Identity, classes and daily-view totals come from one SQL statement. Credited
minutes allocate the existing daily aggregate's integer rounding chronologically
across completed classes on confirmed arrival days. Open/unconfirmed classes
contribute zero. The class-minute sum therefore reconciles with existing daily
totals. See [teacher report rules](TEACHER_REPORTING_PLAN.md).

Deploy the backend before using the admin gateway at
`/admin/api/backend/v1/attendance/teachers/{id}/classes`. No migration is required.

## Legacy kiosk routes

All four routes below return **404 by default** because
`KIOSK_ROUTES_ENABLED=false`. They are compatibility operations for an explicitly
restricted supervised kiosk deployment, not the teacher phone API. If your
deployment intentionally enables them, recreate/restart the app with
`KIOSK_ROUTES_ENABLED=true` and enforce access through deployment network/proxy
rules. Sending an admin key does not enable a disabled route.

They accept no ownership-authenticated teacher identity: possession of an employee
code or class ID is enough for the corresponding public operation. Keep them out
of unrestricted phone deployments. Admin reports/decisions remain protected.

<a id="kiosk-arrival"></a>

### POST /api/v1/attendance/arrivals

Access: public kiosk opt-in. Request DTO (`ArrivalRequest`):

```json
{"employee_code":"T-001"}
```

Employee code is required and normalized using the registry code rules. Success:
**200 ArrivalResponse**, including first request. Same-day retry/reset rules match
owned arrival: pending/confirmed preserved; rejected resets with the same ID.
Missing teacher: **404 TEACHER_NOT_FOUND**; inactive: **409 TEACHER_INACTIVE**.

<a id="kiosk-status"></a>

### GET /api/v1/attendance/arrivals/{id}

Access: public kiosk opt-in. Path: arrival UUID. Request: no body. Success:
**200 ArrivalResponse**. Missing/malformed ID: **404 ARRIVAL_NOT_FOUND**. In phone
mode use the authenticated teacher attendance/current route instead.

<a id="kiosk-start"></a>

### POST /api/v1/attendance/sessions

Access: public kiosk opt-in. Request DTO (`StartSessionRequest`):

```json
{"employee_code":"T-001","classroom_id":"55555555-5555-4555-8555-555555555555","subject":"Mathematics"}
```

Employee code and classroom ID are required for registry-based clients. Subject
is optional string/null. The legacy kiosk may continue to send `room` instead of
`classroom_id` during migration, but never both. Success: **201 SessionResponse**.
Requires an active teacher, active classroom, today's confirmed arrival and no
open class. Errors include TEACHER_NOT_FOUND, TEACHER_INACTIVE,
CLASSROOM_NOT_FOUND, CLASSROOM_INACTIVE, ARRIVAL_REQUIRED,
ARRIVAL_NOT_CONFIRMED and SESSION_OPEN_EXISTS.

<a id="kiosk-end"></a>

### POST /api/v1/attendance/sessions/{id}/end

Access: public kiosk opt-in. Path: class UUID. Request: no body. Success: **200
SessionResponse**. Can close a prior-day or inactive teacher's class under this
legacy deployment model. Missing/malformed ID: **404 SESSION_NOT_FOUND**; already
ended: **409 SESSION_ALREADY_ENDED**. Phone deployments use owned closure or
authenticated, audited admin recovery instead.

## Complete testing workflow

Use Postman's separate admin and teacher cookie contexts described above. After
each login, save that role's csrf_token and let the jar retain its session cookie.
The collections automate many of these variable captures; see
[Postman setup](../postman/README.md) for their actual variable names.

1. **Check readiness:** GET `/ready` must return 200 ready. If not, resolve the
   database/schema/runtime permission issue before testing business routes.
2. **Create an admin through CLI:** use the hidden password prompts. POST admin
   auth/login; keep its cookie and csrf_token. GET admin auth/me verifies login.
3. **Create a profile and classroom:** POST `/api/v1/teachers`; save teacher UUID
   and employee_code. POST `/api/v1/admin/classrooms`; save the classroom UUID.
   Issue an invitation as the admin, activate it through the separate teacher portal without role cookies, then use the teacher-selected password for login. Operator CLI provisioning remains an alternative.
4. **Log in the teacher:** POST teacher auth/login. GET teacher auth/me, GET
   teacher/classrooms for the dropdown, and GET teacher attendance/current.
   Initially arrival/open_session should be null for a new teacher with no
   attendance today.
5. **Request arrival:** POST teacher attendance/arrivals with no body. Save arrival
   UUID. Starting a class while it is pending should return ARRIVAL_NOT_CONFIRMED.
6. **Approve as admin:** GET `/api/v1/admin/arrivals?status=pending`, physically
   verify arrival, then POST `/api/v1/admin/arrivals/{arrivalId}/confirm`.
7. **Start as teacher:** refetch current; POST teacher attendance/sessions with
   selected classroom_id and optional subject. Save class UUID. Repeating start
   while open should fail.
8. **Refresh/recover:** GET teacher attendance/current should return the same open
   class. Do not rely exclusively on local storage or a previously remembered ID.
9. **End as teacher:** POST teacher attendance/sessions/{classId}/end; current now
   has open_session null. A second end returns SESSION_ALREADY_ENDED.
10. **Check reports as admin:** GET daily and teacher history for the returned
    school_date. Expect a confirmed arrival, class count and completed minutes;
    a very short class can yield zero integer minutes.
11. **Exercise recovery:** start another class, deactivate the teacher as admin,
    verify their session fails, then close that class via admin/sessions/{id}/end
    with reason. Reactivate for a new login; revoked cookies remain invalid.
12. **Exercise rejection/ownership separately:** use another teacher/day fixture.
    Reject pending arrival, re-request as that teacher, then approve. A second
    teacher cannot end the first teacher's class; expect SESSION_NOT_FOUND.
13. **Log out or change password:** send the appropriate Origin/CSRF. Expect 204;
    do not parse JSON. Verify the old session is no longer accepted.

Login and account changes do not erase attendance or silently close classes.
After ambiguous network errors, refetch current before deciding whether to retry.
Do not automatically replay a mutation after a CSRF error. Offline submissions
are not queued by this backend.

## Errors and troubleshooting

Ordinary API errors use this DTO; the probe 503 objects above are exceptions:

```ts
interface ErrorBody {
  error: {
    code: string;
    message: string;
    field?: string;
  };
}
```

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "must contain 1 to 32 letters, digits, dot, underscore or hyphen",
    "field": "code"
  }
}
```

Use `error.code` and HTTP status for client logic; `message` is human-readable.
`field` is optional, usually supplied for validation errors. Unknown internals are
hidden behind INTERNAL; the API does not return SQL statements or password hashes.

| HTTP | Code | Meaning/action |
|---|---|---|
| 400 | VALIDATION_ERROR | Invalid body/query/page/field or mixed/foreign credentials. Check optional error.field. |
| 400 | INVITATION_INVALID | Unknown, expired, replaced or consumed invitation; request a replacement from the admin. |
| 401 | INVALID_CREDENTIALS | Login/current password failed, or account cannot log in. |
| 401 | UNAUTHORIZED | Missing, expired, revoked, malformed, duplicate or wrong-mode session; invalid/missing admin key on a protected route. |
| 403 | CSRF_INVALID | Wrong/missing/duplicate Origin or session CSRF proof. Use the configured Origin and this role/session's proof. |
| 404 | TEACHER_NOT_FOUND | Unknown/malformed teacher resource or kiosk employee code. |
| 404 | CLASSROOM_NOT_FOUND | Unknown/malformed classroom; refresh the active-room list. |
| 404 | ARRIVAL_NOT_FOUND | Unknown/malformed arrival resource. |
| 404 | SESSION_NOT_FOUND | Unknown/malformed class or another teacher's class on an owned operation. |
| 404 | NOT_FOUND | Route unavailable, including disabled kiosk paths. |
| 405 | METHOD_NOT_ALLOWED | Unsupported HTTP method on a registered route. |
| 409 | DUPLICATE_EMPLOYEE_CODE | Teacher profile employee code already exists. |
| 409 | EMAIL_IN_USE | Teacher profile contact email already exists. |
| 409 | TEACHER_LOGIN_CONFIGURED | Credentials already exist; use operator recovery. |
| 409 | LOGIN_EMAIL_IN_USE | Login email reserved by another credential or invitation. |
| 409 | DUPLICATE_CLASSROOM_CODE | Classroom create/update reused an existing code. |
| 409 | CLASSROOM_IN_USE | A class session references the room; deactivate it instead. |
| 409 | TEACHER_INACTIVE | Kiosk teacher cannot request/start; phone account denial normally uses 401. |
| 409 | CLASSROOM_INACTIVE | Selected classroom was deactivated; refresh and choose another. |
| 409 | ARRIVAL_REQUIRED | No arrival for today's class start. |
| 409 | ARRIVAL_NOT_CONFIRMED | Pending/rejected arrival cannot start a class. |
| 409 | ARRIVAL_ALREADY_CONFIRMED | Repeat admin confirmation of a confirmed arrival. |
| 409 | ARRIVAL_NOT_PENDING | Decision attempted on an incompatible arrival state. |
| 409 | SESSION_OPEN_EXISTS | Close the existing class, including prior-day classes, before starting another. |
| 409 | SESSION_ALREADY_ENDED | Class was already closed; refetch state. |
| 413 | PAYLOAD_TOO_LARGE | Auth/teacher/recovery request exceeds 4096 bytes. |
| 429 | RATE_LIMITED | Login throttled; respect Retry-After seconds. |
| 408 | REQUEST_CANCELED | Operation context was canceled; a disconnected client might not receive this response. |
| 504 | REQUEST_TIMEOUT | Operation exceeded its request deadline. |
| 500 | INTERNAL | Unexpected server/database failure; inspect server logs. |

Admin and teacher login rate buckets are separate: five email failures/in-flight
attempts in a 15-minute window and 300 direct-peer attempts per minute, with
bounded tracking maps. A successful login clears its email failure bucket. Do not
run password-guessing loops during manual testing. The deployment requires one
replica and ingress throttling; forwarding headers do not determine peer identity.

If Postman returns 400 credentials, inspect the entire Cookie header/jar and
remove the foreign role or API key. If login succeeds but later requests return
401, check host consistency, cookie secure mode, expiry, reset/revocation and
activity state. Secure cookies need HTTPS; local HTTP needs the explicitly
configured loopback insecure mode.

`/ready` 503 with `/health` 200 usually means schema/grants/required objects are
not ready, rather than a stopped process. Confirm the intended database and use
the documented migration/runtime-provisioning procedure. Do not reset volumes or
change credentials blindly. Readiness itself never changes the database.

## Source references and related guides

This file describes implemented behavior, not future endpoints. Maintain it with
changes to the following sources:

- [Route registrations](../internal/delivery/http/route/route.go) and neighboring route files.
- [Request DTOs](../internal/delivery/http/request/) and [response DTOs](../internal/delivery/http/response/).
- [Auth handler](../internal/delivery/http/handler/auth.go), [teacher auth handler](../internal/delivery/http/handler/teacher_auth.go), [owned attendance/recovery handler](../internal/delivery/http/handler/teacher_attendance.go).
- [Error mapping](../internal/delivery/http/handler/errors.go) and [error DTO](../pkg/response/response.go).
- [Teacher contract](TEACHER_ACCESS_PLAN.md), [admin contract](ADMIN_AUTH_PLAN.md), [frontend handoff](../PLAN.md).
- [Postman instructions and both collections](../postman/README.md), [test-seed usage](TEST_SEED.md), [verification evidence](AUTH_TESTING.md).

There is no admin-list API, public signup/reset-email API, teacher self-history
API, general class-detail/list API, profile-edit/delete API or audit-read API in
this release. Operator commands cover credential provisioning/reset/revocation;
the HTTP registry PATCH supports activity only.
# Subject registry (backend schema 12)

The admin portal manages the subject list at `/admin/subjects` through its
same-origin gateway. Backend operations are POST/GET `/api/v1/admin/subjects`,
GET/PATCH/DELETE `/api/v1/admin/subjects/{id}`. A subject has `id`, unique
`code`, required `name`, `active`, `created_at`, and `updated_at`. PATCH can
change code/name/activity. DELETE succeeds only while no teaching session
references the subject; otherwise show `SUBJECT_IN_USE` and offer deactivation.
Subject changes do not rewrite a session's saved name snapshot.
