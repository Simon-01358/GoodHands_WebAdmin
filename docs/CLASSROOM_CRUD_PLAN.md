# Admin classroom CRUD implementation plan

Status: implemented, 2026-11-30. Backend milestone: M13 in the backend repository. Frontend milestone: [F4](../PLAN.md#f4--classrooms-and-class-recovery).
This contract extends completed M12; GET-by-ID and guarded DELETE are live.

## Endpoint contract

All paths use `/api/v1/admin/classrooms`. Admins use a validated admin session
or X-Admin-Key. Session mutations require exact Origin and session-bound CSRF;
key-only requests use existing AdminAccess behavior. Responses are no-store.
Teacher cookies and mixed credentials retain the existing rejection rules.

| Method | Path suffix | Result | Status |
|---|---|---|---|
| POST | none | 201 ClassroomResponse | Implemented |
| GET | none | 200 ClassroomResponse[] | Implemented |
| GET | `/{id}` | 200 ClassroomResponse | Implemented |
| PATCH | `/{id}` | 200 ClassroomResponse | Implemented |
| DELETE | `/{id}` | 204, empty body | Implemented |

PATCH supplies update semantics; PUT and bulk operations are outside this scope.
Teacher GET `/api/v1/teacher/classrooms` remains the active dropdown endpoint.

## Inputs and responses

Create accepts one object, for example:

```json
{"code":"A-101","name":"Room 101"}
```

The classroom starts active. Code is unique, trimmed and uppercased, 1–32 ASCII
letters/digits/dot/underscore/hyphen. Name is optional, trimmed, at most 100 Unicode
characters. Arrays are unsupported. List retains `active=true|false|all`, default
all; limit defaults 50, maximum 100; offset is nonnegative; order is code then ID.

PATCH accepts any nonempty subset of code/name/active. Omitted fields stay
unchanged; a blank name string clears the name. Retain existing null behavior
(null is treated as omitted by the current PATCH DTO). Invalid code/filter/page or
empty updates return 400 VALIDATION_ERROR. Duplicate code returns 409
DUPLICATE_CLASSROOM_CODE. No client timestamps or identity edits are supported.

ClassroomResponse contains id, code, name (string/null), active, created_at and
updated_at. GET-by-ID uses that same response for active or inactive rooms.
Missing/malformed IDs return 404 CLASSROOM_NOT_FOUND for GET/PATCH/DELETE.

## Deletion and history

DELETE permanently removes an unused classroom, whether active or inactive.
Any referencing class_sessions row, completed or open, blocks deletion with
409 CLASSROOM_IN_USE. Use PATCH active=false to retire a referenced room.
Never cascade-delete class sessions, clear their classroom IDs or rewrite room
snapshots. Repeated deletion returns 404; success has no JSON body.

Implement deletion in storage with a classroom FOR UPDATE lock and a DELETE in
the same transaction. Existing classroom starts acquire FOR SHARE; their shared
lock must continue through commit. A start that wins commits its reference and
blocks subsequent deletion; deletion that wins makes a waiting start return
CLASSROOM_NOT_FOUND. Preserve fk_class_sessions_classroom as the final guard for
all writers. Translate that FK violation in the delete operation specifically to
ErrClassroomInUse; keep existing insert-side CLASSROOM_NOT_FOUND mapping intact.

GET can reuse ClassroomRepository.GetByID. Add explicit service/handler methods,
repository Delete and the new domain sentinel/error response. Maintain dependency
direction and SQL contexts. Review PATCH concurrency so disjoint field updates
cannot overwrite a concurrent change through a stale read-modify-write cycle.

## Permissions and migrations

The runtime has a classroom-only DELETE grant. M13 grants DELETE only
on classrooms; provisioning still denies classroom TRUNCATE and identity/creation
time UPDATE, and retains all attendance/audit/auth DELETE restrictions. Update the
unsafe-grant query, grant regression tests, AGENTS and skills to document the
specific exception. Operator session cleanup remains unchanged.

Existing schema 10 already has the required FK and indexes. No new migration or
readiness-version bump is expected. Never edit migration 00010 if applied. Re-run
runtime provisioning for the approved deployment after implementing the new grant.

## Postman and frontend handoff

Use [Goodhands Admin API](<../postman/Goodhands Admin API.postman_collection.json>)
for all admin CRUD requests. Create/list/get/update are in 4 Classrooms. DELETE
and its 409/404 examples are under Manual actions, outside normal runner sequences.

Use captured classroomId, admin cookie, authOrigin and csrfToken.
Do not put admin CRUD into the teacher collection. Add 204 empty-body checks,
404 after successful delete, 409 for an in-use fixture and active-state examples.
Use a dedicated disposable classroom for deletion to avoid consuming a dropdown
fixture used by another workflow. Clear only the deleted fixture's captured ID.

Update API_GUIDE, FRONTEND_PLAN, DATABASE, README, Postman README and checkpoint
with actual implemented routes and evidence. Frontend can expose delete for unused
rooms and offer deactivation after CLASSROOM_IN_USE. Historical snapshots remain
the display source for recorded sessions.

## Acceptance before marking M13 complete

2026-11-30: disposable Docker PostgreSQL 17.6 database `goodhands_m13_test`
at loopback port 55484. Build/vet/unit and full PostgreSQL race suite passed;
targeted start/delete lock race passed in both commit orders. Phone smoke passed
58 checks including admin session/key CRUD access, role/mixed-credential denials,
CSRF and guarded delete; legacy smoke passed 38 checks. Runtime grant suite passed.
No main database or existing Compose volume was used. Browser/Postman runtime and
remote CI are not claimed.

- Build/vet/unit checks plus disposable PostgreSQL integration/race checks.
- Admin session and key CRUD; teacher/unauthenticated/mixed-credential denials;
  exact Origin/CSRF and no-store on both success and errors.
- Missing/malformed/repeated IDs; duplicate code; invalid body/filter/page; patch
  field preservation; active and inactive single-record reads.
- Allowed runtime unused-room deletion and denied deletion when referenced;
  retained TRUNCATE/auth/audit restrictions and unchanged historical records.
- Real concurrent start/delete outcomes: no orphaned reference or success after
  a committed delete. Cover legacy starts linking existing classroom codes too.
- Live CRUD, existing phone/legacy smoke and readiness remain successful. Parse
  both Postman collections/scripts and check documentation links/diff.
- Record actual results in PLAN progress/change logs. Main databases and existing
  Docker volumes remain outside verification targets.

## Admin frontend delivery — 2026-12-07

Provide `/admin/classrooms`, `/admin/classrooms/new` and `/admin/classrooms/[id]` with list filters, Previous/Next pagination, create/edit forms and activity controls. Lists have no total count. Preserve omitted PATCH fields and use an empty name string when clearing the name.

Require a confirmation dialog for deletion. On CLASSROOM_IN_USE preserve the row and offer deactivation; on 204 remove/refetch it without parsing JSON. Display duplicate-code and validation errors without discarding input. Use only session authentication through the frontend gateway and refresh authoritative data after mutations or concurrent conflicts. The storage/permission implementation sections above describe completed backend work, not database work for this repository.

## Frontend F4 implementation

The admin portal implements the classroom list/create/detail/edit/activity/delete flows described above. In-use deletion offers deactivation, and empty successful deletion responses are handled without JSON parsing. The dashboard and teacher recovery pages support audited class closure with a required reason; feedback uses the session's historical room snapshot. See the local verification record in [PLAN.md](../PLAN.md#f4-completion--2026-12-07). Backend database acceptance above is separate from the frontend's isolated browser tests.
