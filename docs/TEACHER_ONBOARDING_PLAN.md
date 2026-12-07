# M14 · Teacher onboarding from the admin portal

**Backend routes implemented.** M14.2 provides schema-11 invitation storage and atomic activation; M14.3 exposes the three HTTP operations below with session-only admin authorization and activation abuse controls. M14.4 backend acceptance passed on 2026-12-07; frontend browser acceptance remains pending. The operator CLI remains supported. The employee code remains the school identifier and the profile contact email stays optional.

## Admin portal

1. Use the existing profile form. After creation, keep the returned teacher UUID. Also offer **Set up login** on an existing active teacher’s detail page.
2. Show a separate login email field. The form can suggest the contact email, but the admin must confirm the intended address. Allow saving a profile without inviting the teacher.
3. Issue an invitation and show the setup link once. For the first release, the admin privately gives the link to the verified teacher. This design requires no email delivery service. Anyone holding the link can claim it.
4. If invitation creation fails after profile creation, retry from the saved profile. For an expired or lost link, issue a replacement. Once credentials exist, direct staff to the existing account recovery process.

## Implemented HTTP contract (M14.3)

| Operation | Request | Success |
|---|---|---|
| Read login status | GET `/api/v1/admin/teachers/{id}/login-status` | 200 with `{"status":"unconfigured"}`, `pending`, `expired` or `configured` |
| Issue or replace invitation | POST `/api/v1/admin/teachers/{id}/invitations` with `{"login_email":"teacher@example.com"}` | 201 with `setup_url` and UTC `expires_at` |
| Claim invitation | POST `/api/v1/teacher/auth/activate` with `{"token":"…","password":"…"}` | 204 with empty body. Teacher then uses the existing login route. |

Require an individual admin session for both admin operations. Reject shared keys and mixed credentials. Require exact Origin and session CSRF for issuance. Return 404 for unknown teacher, 409 for inactive teacher, existing credentials or an email already assigned to another teacher. Validate login email using the current credential policy. Use a trusted configured teacher portal URL, including when the two portals have separate repositories.

`TEACHER_ONBOARDING_URL` selects the setup page and defaults to
`${TEACHER_AUTH_ORIGIN}/teacher/activate`. It must use the teacher auth origin and
contain no query or fragment. Issue responses append the token as `#token=...`.
Activation rejects cookies, API keys and Authorization headers, requires the exact
teacher Origin, accepts strict JSON up to 4 KiB and applies independent bounded
per-peer and per-token process-local limits. Invalid, expired, replaced, consumed
and unknown tokens all return `400 INVITATION_INVALID`.

## Teacher portal

Open a setup page with the token in the URL fragment. Read it into memory and remove it from the address bar. Opening the page must never consume the invitation. Ask the teacher to enter and confirm a password using the existing password policy. Submit on explicit confirmation with the configured Origin. On success show the normal login screen. For an expired, replaced, consumed or unknown token, show the same invalid-invitation message and direct the teacher to the school admin.

## Implemented storage and service work (M14.2)

- Migration 00011 adds `teacher_invitations` with Up/Down, canonical login email, unique SHA-256 token digest, issuer admin ID, expiry and terminal state. The default lifetime is 24 hours and issuance generates 32 random bytes. Partial unique indexes keep at most one current invitation per teacher and login email. Down removes invitations and the guarded function while preserving credentials and attendance.
- Issue/replacement lock the teacher before credential and invitation state. Deactivation and operator credential creation invalidate pending invitations. Activation executes the guarded `activate_teacher_invitation` database function, which rechecks the active teacher, missing credentials, token identity, terminal state and database-clock expiry under locks, then inserts credentials and consumes the invitation atomically. Concurrent claims or CLI provisioning cannot overwrite a password.
- Reuse the existing password validation, bounded Argon2id gate and email normalization. Limit activation attempts and request size. Suppress token, password and setup URL in logs, audit payloads and analytics. Use no-store on responses. Record issuance and claim against the teacher without recording secrets.
- Runtime receives invitation SELECT/limited INSERT/terminal UPDATE and EXECUTE on the guarded activation function. It has no direct credential INSERT, invitation DELETE/TRUNCATE or immutable-field UPDATE. Readiness requires schema 11, invitation constraints/indexes/function/projections and refreshed runtime grants.

The domain/usecase, PostgreSQL and HTTP layers now expose status, issuance and activation. Consumer DTOs and the testing sequence are documented in [TEACHER_ONBOARDING_API.md](TEACHER_ONBOARDING_API.md); the backend acceptance record follows.

## Acceptance and handoff

M14.4 backend acceptance passed on 2026-12-07 using a fresh disposable Docker
PG17.6 database: migrations through 11, restricted runtime provisioning and full
serial race suite, including onboarding HTTP and owned attendance tests. Build,
vet and both Postman collection JSON checks passed. See
[API DTOs and testing steps](TEACHER_ONBOARDING_API.md). Postman GUI and frontend
browser/cookie-relay execution are not claimed.

- Exercise profile-only creation, invitation of a new and an existing profile, replacement, expiry, double claim, concurrent CLI creation, duplicate email and deactivation/reactivation. Verify authentication, Origin, CSRF, role rejection and existing teacher login after migration.
- In the admin Postman collection add status and issue requests. In the teacher collection add activation. Keep token and password in private local variables. Add live API examples to the API guide when the routes ship.
- On disposable PostgreSQL, verify migration Up/Down/Up, restricted runtime grants, build, vet, race tests and phone/legacy smoke. Across both portals verify admin issue → teacher sets password → teacher login → arrival request → admin approval.
- Copy this guide into both frontend repositories alongside the existing frontend and role contracts. Implement the admin and teacher screens against the same released backend revision.

## Admin frontend delivery — 2026-12-07

Track implementation in [PLAN.md F2](../PLAN.md#f2--teacher-registry-and-onboarding). This repository owns profile creation, login-status display and issue/replacement. The separate teacher portal owns fragment handling, password confirmation, activation and normal teacher login. Keep the backend-returned setup URL unchanged and do not construct it using the admin portal origin.

Use explicit confirmation before replacing a pending invitation, because replacement invalidates the earlier link. Keep the returned link in transient UI state only and clear it on dismissal, navigation or logout. A profile remains saved after an issuance failure; retry issuance against its existing UUID. Automated email delivery is outside the first release.

## Frontend F2 implementation

The admin profile detail page now implements login-status display, separate login-email confirmation, issue/replacement and one-time private link sharing. Profile-only creation and issuance retry from the saved UUID are supported. Setup links are cleared on dismissal/navigation; no invitation secrets are persisted or logged. F2 local verification and remaining cross-portal acceptance are recorded in [PLAN.md](../PLAN.md#f2-completion--2026-12-07).
