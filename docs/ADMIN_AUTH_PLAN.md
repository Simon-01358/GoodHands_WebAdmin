# Admin authentication — implemented backend contract

M14.3 implements individual-admin teacher login-status and invitation issuance routes; shared API keys are deliberately rejected for those operations. [Teacher onboarding plan](TEACHER_ONBOARDING_PLAN.md).

Status: **backend M7 complete; frontend F1 implemented with local acceptance recorded in ../PLAN.md** · Updated for admin frontend: **2026-12-07**
Backend milestones refer to the backend repository. Frontend tasks: [PLAN.md F0–F6](../PLAN.md#9-admin-frontend-milestones).

The selected direction is application-managed admin email/password login in Go, with Next.js login screens and a same-origin server gateway. This replaces the earlier proposed OIDC-provider approach for the first release. One admin is sufficient initially; the schema supports several admins with the same admin permissions. No public account registration or teacher accounts are included in the implemented M7 release. Personal-phone teacher accounts are implemented separately in [TEACHER_ACCESS_PLAN.md](TEACHER_ACCESS_PLAN.md) under M10; they must not use admin cookies or grant admin permissions.

Protected HTTP routes accept validated sessions with individual `admin:<uuid>` actors or `ADMIN_API_KEY` with the shared `admin-api-key` actor. Migration 00008 and repository persistence are implemented; M7.3 implements the operator CLI, email/password policy and Argon2id encoding. M7.4 implements hash verification and session services; M7.5 implements the HTTP endpoints and auth configuration below; M7.6 implements business-route session authorization. M0–M5 acceptance remains valid for that original scope.

## 1. Responsibilities and dependency order

1. Implement backend M7 accounts, sessions, authorization and security controls.
2. Publish and verify the agreed authentication contract against a disposable PostgreSQL database.
3. Integrate frontend F1 login and session gateway with that contract.
4. Complete teacher/admin screens and deployed browser acceptance.

Go owns credential verification, password hashes, session creation/revocation, admin activity checks and authorization for protected APIs. Next.js owns forms, same-origin forwarding, server-rendered route guards, cookie relay and UX. The frontend has no direct access to auth or attendance database tables.

A hidden admin page or a Next.js-only session check cannot authorize a Go request. Every protected Go request must validate the session. Next.js checks `/auth/me` for protected rendering; the eventual data request is independently authorized in Go.

## 2. Implemented storage (M7.2)

Migration 00008 adds the two tables below; current readiness requires version 11
(teacher persistence in 00009, classrooms in 00010 and invitations in 00011) plus all constraints,
indexes and readable projections. Never edit applied migrations. Down drops auth
state only; old sessions/accounts cannot be recovered by Up. Reprovision runtime
grants after migrating.

| Table | Fields and constraints |
|---|---|
| `admins` | UUID `id`, trimmed normalized unique `email`, `password_hash`, `active`, `created_at`, `updated_at`, `password_changed_at`. Store only the encoded password hash including algorithm parameters and salt. |
| `admin_sessions` | UUID `id`, `admin_id` FK, unique `token_hash`, `created_at`, `last_seen_at`, `expires_at`, `revoked_at`. Index expiry and admin/session lookup. Never store the raw bearer session token. |

Trim and ASCII-lowercase the complete email at provisioning and login. Accept only conventional ASCII addresses up to 254 bytes; reject whitespace, controls and malformed local/domain parts. Store the canonical address with a SQL uniqueness constraint; do not apply provider-specific plus/dot rewriting. Preserve admins referenced by audit records; deactivate rather than delete accounts. All first-release accounts have the admin role; more granular roles need future scope.

Runtime has auth SELECT, column-level password/timestamp UPDATE, session INSERT and last-seen/revocation UPDATE only. Account creation/activity changes require operator credentials. Repository responses omit token hashes; password hashes are confined to a credential record with JSON exclusion. Do not log credential records.

Persistence operations lock the account before session rows. Password replacement and activity changes revoke sessions in the same transaction. Session issuance rechecks the verified password hash and account activity under that lock; stale verification cannot survive a concurrent reset. Session lookup checks activity, revocation and caller-supplied absolute/idle timing, with at-most-minute touches. These are storage primitives; M7.3 supplies operator policy/hashing; M7.4 implements login verification and session timing policy; M7.6 implements business-route HTTP authorization.

`make cleanup-sessions` uses operator credentials, deletes at most 1000 expired/revoked sessions and skips locked rows. Schedule hourly, monitor exit status/count, and adjust frequency for backlog. Idle-expired sessions age out at absolute expiry. Runtime retains no DELETE privilege. Cleanup does not touch attendance audit rows; no timer runs in API startup.

## 3. Password and account lifecycle

- Use Argon2id with a random 16-byte salt, 32-byte output, 19 MiB memory, two iterations and one lane. Store an encoded version/parameters/salt/hash string and reject excessive encoded costs before verification. Limit concurrent verifications to four per process and tune on deployment hardware before release. Never encrypt passwords for recovery or store plaintext.
- Passwords must contain 15–128 Unicode code points and at most 512 UTF-8 bytes. Preserve exact input including spaces; reject invalid UTF-8, controls and NUL. Apply this to CLI create/reset and password change. Login caps input at 512 bytes and gives no policy hints on failure. This operator-provisioned release has no password blocklist.
- Login failure for unknown email, wrong password or inactive admin returns the same generic 401 response; use a dummy password verification path for unknown accounts to reduce obvious timing differences.
- Use bounded in-process buckets: five failed attempts per canonical email per 15 minutes and 300 requests per direct peer IP per minute. Return 429 with Retry-After for 15 minutes on an email limit; expire buckets and cap memory. Success clears the email failure bucket. Run one Go replica until a shared ingress limiter is deployed; also throttle the ingress. The direct peer is normally the Next.js gateway, so the peer limit is a broad load cap; the email limit remains the primary account protection. Ignore untrusted forwarding headers for source identity.
- Provision the first and later admins using an operator CLI command with an interactive password prompt. Do not seed real credentials, pass passwords in CLI arguments, or add plaintext admin passwords to `.env.example`.
- Authenticated password change requires the current password, revokes existing sessions and requires login again. The current session is also revoked, and the frontend returns to login.
- Forgotten-password recovery initially uses a privileged operator CLI reset with an interactive prompt and revoke-all-sessions operation. Email reset links/invitations, public signup, MFA and account-management screens are deferred; reconsider MFA before broader external exposure.
- CLI deactivate/reactivate and revoke-all support individual access revocation. Session validation checks `admins.active` on every protected request. Re-enabling an admin must not revive old sessions.

See [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) for hashing rationale. M7.3 implements password policy and encoding for the operator CLI; M7.4 implements verification and session lifecycle services; M7.5 implements cookies, auth-endpoint CSRF/Origin checks and throttling.

## 4. Sessions, cookies and CSRF

Generate a random 32-byte bearer on login, encode as unpadded base64url and store only its SHA-256 hash. Derive the session CSRF proof as HMAC-SHA-256(key = raw bearer bytes, message = `goodhands-csrf-v1`), encoded as unpadded base64url. Go can reproduce it from the cookie on login/me and unsafe requests without storing a reversible CSRF value. Sessions expire eight hours after creation or 30 minutes after last activity, whichever is earlier. Check both deadlines, revocation and admin activity on each protected request. Update last_seen_at at most once per minute, atomically for a valid session. Idle renewal does not extend absolute expiry. There is no automatic bearer rotation; each login creates a new bearer and therefore a new CSRF proof. Use a testable clock.

Production cookie: `__Host-goodhands_admin`, host-only (no Domain), HttpOnly, Secure, SameSite=Lax, Path=/ and Max-Age at most 28800. Local HTTP cookie: `goodhands_admin_dev` with the same attributes except Secure=false, allowed only with a loopback trusted origin. Logout and password change clear the exact issued cookie name and Path with Max-Age=0. Never put the bearer in JSON or browser storage.

Browser calls only Next.js on its own origin. Next.js relays the dedicated auth cookie to Go and relays only the expected auth Set-Cookie headers back to the browser. Do not forward arbitrary browser cookies or upstream Domain attributes. Preserve expiry/Secure/HttpOnly/SameSite and deletion semantics. A logout/password change response must clear the same cookie name/path used at login. Server-side fetch does not automatically forward incoming browser cookies: implement the request-scoped relay explicitly, including for Server Components.

Go returns the session-bound CSRF token only from login/me; browser code holds it in memory and sends `X-CSRF-Token` on every cookie-authenticated mutation. Go computes the expected proof from the authenticated cookie and compares it in constant time. API-key-only calls require no CSRF token. Go and Next.js require one exact configured browser Origin (scheme, host, port) for login and every unsafe cookie-authenticated request. Missing, null, malformed or mismatched Origin is rejected. Next.js validates the incoming Origin and forwards it unchanged. Go never trusts Host, Referer or arbitrary forwarded headers as an Origin substitute. Keep Go private to the gateway in deployment. Auth JSON request bodies have a 4 KiB limit and return 413 when exceeded. A reload obtains CSRF through `/auth/me`.

All session/auth responses are `Cache-Control: no-store`. Logout revokes the server session and clears the browser cookie. Password reset/deactivation must invalidate sessions, not merely remove a UI cookie. Never log passwords, raw sessions, CSRF tokens, cookies or key material.

References: [OWASP sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

## 5. Implemented Go auth API (M7.5)

Prefix `/api/v1/auth`. Frontend mapping `/api/backend/v1/auth`. Existing attendance endpoints remain as documented in ../PLAN.md §6.

| Method | Path | Input/access | Success |
|---|---|---|---|
| POST | `/api/v1/auth/login` | JSON `{email,password}`; valid Origin, body/rate limits | 200 AdminSessionView plus session Set-Cookie |
| GET | `/api/v1/auth/me` | Valid active session | 200 AdminSessionView |
| POST | `/api/v1/auth/logout` | Valid session and CSRF | 204, revoke session and clear cookie |
| POST | `/api/v1/auth/password` | Valid session, CSRF; `{current_password,new_password}` | 204, revoke all sessions and clear cookie |

Implemented response, with no password/hash/raw session token:

```ts
interface AdminSessionView {
  admin: { id: string; email: string; active: true };
  expires_at: string; // absolute expiry; idle expiry may end it sooner
  csrf_token: string; // CSRF proof, not the bearer credential
}
```

Use the existing `{error:{code,message,field?}}` envelope. Errors: 400 VALIDATION_ERROR; 401 INVALID_CREDENTIALS for login and UNAUTHORIZED for missing/expired/revoked/inactive sessions; 403 CSRF_INVALID for missing/invalid CSRF or Origin; 413 for an oversized auth body; 429 RATE_LIMITED with Retry-After; 500 INTERNAL; existing timeout handling retained. Frontend clears private state and redirects to login on session 401; 403/429 need specific feedback. An already-expired logout with valid Origin returns 401 while expiring the browser cookie (tested). No public signup/admin-list/delete/reset-email endpoints are included.

Implemented CLI (`go run ./cmd/dbtool admin ...`): `admin create --email`, `admin reset-password --email`, `admin deactivate --email`, `admin reactivate --email`, and `admin revoke-all --email`. Create/reset prompt twice on a TTY without echo; reject password arguments and piped input. CLI uses migration credentials and checks membership in the admins table-owner role; runtime credentials are rejected even for revoke-all. The selected database and operator role are displayed before mutation. Database failures are sanitized. See README for runnable commands. No password reset UI should be advertised in the first frontend release; show operator contact instructions instead.

## 6. Existing protected routes and audit identity

M7.6 authorizes all teacher methods, reports and `/api/v1/admin/*` using validated admin sessions or controlled API-key access. Kiosk routes remain under their existing public/network access policy; an admin account does not authenticate a teacher.

Keep X-Admin-Key compatibility for controlled internal scripts/Postman/backend smoke during migration. It remains a full-power machine credential, not the frontend user's login. The Next.js browser admin path must use sessions and must not attach the shared key as a fallback when a session fails. An invalid presented session must not be silently elevated by an added service key. Test credential precedence and mixed-credential rejection explicitly.

Session-authenticated arrival decisions record a server-derived stable actor `admin:<uuid>`. API-key decisions retain `admin-api-key`. Never accept a client actor header. Historical audit snapshots remain unchanged; existing text actor columns need no speculative rewrite. Individual attribution applies only to new session-authenticated decisions. Authentication event logs record sanitized IDs/outcomes; do not write arbitrary auth events into attendance audit entities.

Reject requests containing both a session cookie and `X-Admin-Key` with 400 VALIDATION_ERROR before validating either. A present invalid session never falls back to the key. Key-only calls retain the current path; cookie-only calls validate the session. ADMIN_API_KEY stays required by existing config until a separately reviewed compatibility decision changes that requirement. Do not remove it, weaken constant-time comparison or break the existing smoke runner as part of documentation work.

## 7. Configuration and deployment planning

Active M7.5 configuration names: `ADMIN_AUTH_ORIGIN` (one exact browser origin, required for auth), `ADMIN_AUTH_COOKIE_SECURE` (true in production; false only for loopback development), `ADMIN_AUTH_SESSION_ABSOLUTE` (default 8h), `ADMIN_AUTH_SESSION_IDLE` (default 30m), `ADMIN_AUTH_LOGIN_SINGLE_REPLICA` (must be true until a shared ingress limiter exists). Validate positive durations and idle < absolute. Cookie names, Argon2id cost and login limits are fixed first-release constants. Go uses direct peer IP and configured Origin, so no trusted forwarding-header setting is needed. Startup validates these names; existing environment files must supply the Origin and single-replica acknowledgement. The template and Compose allowlist include them.

No OIDC client credentials or frontend-owned password database are required for this selected direction. Frontend needs only the Go base URL, timeout, public school timezone and the final origin/session relay settings. Server-to-server traffic carrying passwords/cookies needs HTTPS or an equivalently trusted private transport; browser traffic always needs HTTPS in production.

Use database/sql transactions and repository interfaces for state, Go request contexts/timeouts and least-privilege roles. Account/password operations need constrained authorization; session limits must remain consistent under concurrent requests. Document account backup/recovery, session revocation after restoration, and migration rollback consequences (Down removes auth state and logs everyone out).

## 8. Definition of done

- New migrations tested up/down/up only on disposable DBs; runtime grants and readiness match the new schema version.
- Login rejects bad/inactive users, issues a fresh protected cookie and never exposes credential material.
- All protected API routes reject unauthorized sessions; expiry, logout, reset and deactivation revoke access; public kiosk behavior stays explicit.
- CSRF, login limits, malicious origins, Go cookie issuance/deletion, two admins, competing requests and individual audit actors have regression coverage.
- Existing API-key smoke and arrival/session/report tests pass, plus new session-authenticated acceptance.
- Separate frontend F6 acceptance (not a backend M7 completion requirement): Next.js production build and Playwright prove login → protected teacher/arrival/report action → logout → denied access, with no API key in browser bundles.
- README, AGENTS, database docs, frontend contracts and environment examples describe implemented behavior rather than this proposal.

## M7.4 implemented service boundary

`NewAdminAuth` validates positive idle < absolute expiry, accepts an injectable clock
and prepares a random dummy password hash. Login uses the same verifier for unknown
and inactive accounts, produces generic credential errors, and rechecks the verified
hash/activity under the account lock when issuing sessions. Each login generates a
new 32-byte bearer; only SHA-256 hashes reach storage. Bearers are JSON-excluded and
only the future cookie writer receives them. Me returns identity/expiry and the
session-bound CSRF proof without a bearer. Logout requires a valid session; password
change verifies the current password and revalidates the session/activity/hash in the
mutation transaction before replacing the hash and revoking all sessions.

Argon2 verification accepts exactly the first-release version/cost/salt/output format
and rejects larger costs before KDF allocation. Hashing and verification share a
four-operation context-aware gate. In-progress Argon2 work is bounded but cannot be
interrupted; cancellation is checked before and after it. M7.5 adds auth HTTP routes, cookies, Origin/CSRF enforcement, bounded login limits and validated configuration. M7.6 implements business-route authorization.

M7.5 deployment/details: see README HTTP auth section for configuration, precise error codes, cookie relay and bucket capacity behavior. The limiter reserves in-flight email attempts, refunds internal failures, caps each identity map at 10,000 and rejects at capacity. It ignores forwarding headers and requires one replica plus ingress throttling. M7.6 protects teacher/report/admin routes with sessions; M7.7 regression and M7.8 backend release acceptance are complete.

M7.6 middleware rejects a recognized presented cookie plus an API-key header before checking either (including malformed/empty cookies). Wrong-mode and duplicate session cookies fail closed. Key-only calls keep the existing constant-time middleware and shared actor; session calls independently recheck active sessions, require Origin/CSRF for unsafe methods and derive the actor from the returned admin ID. Protected responses are no-store. Unknown auth failures log only a sanitized message. Public kiosk routes remain unchanged.

M7.7 regression coverage is complete; [AUTH_TESTING.md](AUTH_TESTING.md) maps
unit/HTTP/PostgreSQL tests to the contract and records actual local execution.
M7.8 passed on a fresh disposable native PostgreSQL 17.6 stack on 2026-11-17; see the execution record in AUTH_TESTING.md. Current Docker auth, remote CI and frontend browser acceptance are not claimed.

M10.4 implements the role-separation contract finalized on 2026-11-24: admin
routes reject foreign teacher cookies, preserve key-only business access and
require the gateway to relay only one role cookie per request.
See [teacher contract §9](TEACHER_ACCESS_PLAN.md#9-frozen-m101-implementation-contract--2026-11-24). These changes are now active under M10.4; existing admin login payloads remain unchanged.

M10.5 adds protected POST /api/v1/admin/sessions/{id}/end with required JSON reason,
strict 4 KiB input and existing AdminAccess. It closes active/inactive teachers'
classes at server current time and atomically audits CLOSE with the trusted actor;
no profile reactivation/backdating. Existing admin arrival/report/teacher routes
remain available when public kiosk paths are disabled (now the default).

## Admin repository integration — 2026-12-07

This repository has been migrated to a Next.js foundation with a responsive English shell. F1 implements the same-origin auth gateway, protected page checks, browser session recovery, logout and password change. The browser mapping is `/api/backend/v1/auth/{login,me,logout,password}`. Business endpoints are added explicitly with later feature milestones. Teacher activation and role-specific teacher cookies belong to the separate teacher portal. Onboarding reads and issuance require individual admin sessions even though older business routes retain backend key compatibility. The frontend never uses that compatibility key.

Frontend acceptance must verify production and loopback cookie issuance/deletion, reload restoration, exact Origin, CSRF, expired logout, revocation, and rejection of foreign/mixed credentials at the upstream boundary. Backend acceptance evidence above does not establish frontend browser acceptance.
