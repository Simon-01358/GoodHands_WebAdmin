# Teacher onboarding API and testing

Requires schema 11 and refreshed runtime grants. Configure TEACHER_ONBOARDING_URL
on the same origin as TEACHER_AUTH_ORIGIN. Default page: /teacher/activate.

| Method and path | Request | Response |
|---|---|---|
| GET /api/v1/admin/teachers/:id/login-status | Admin session cookie | 200 `{"status":"unconfigured"}`; other states: pending, expired, configured |
| POST /api/v1/admin/teachers/:id/invitations | Admin cookie, Origin, X-CSRF-Token; `{"login_email":"teacher@example.com"}` | 201 `{"setup_url":"http://localhost:3000/teacher/activate#token=REDACTED","expires_at":"2026-12-08T12:00:00Z"}` |
| POST /api/v1/teacher/auth/activate | Origin; `{"token":"REDACTED","password":"teacher-chosen-passphrase"}` | 204, empty body; no login cookie is issued |

All responses use Cache-Control: no-store. Admin operations require an individual
admin session; shared keys are rejected. Activation rejects existing role cookies,
API keys and Authorization headers. Mutation Origin must exactly match configured
origin. Bodies are strict JSON objects up to 4096 bytes; unknown/duplicate fields
are rejected. Password policy: 15–128 Unicode characters, at most 512 UTF-8 bytes,
no controls. Login email is separate from teacher profile contact email.

| Status/code | Meaning |
|---|---|
| 400 VALIDATION_ERROR | Invalid JSON, email/password or credential sources |
| 400 INVITATION_INVALID | Unknown, expired, replaced or consumed token |
| 401 UNAUTHORIZED | Missing/invalid admin session or malformed role cookie |
| 403 CSRF_INVALID | Missing/wrong Origin or issuance CSRF proof |
| 404 TEACHER_NOT_FOUND | Missing or malformed teacher UUID |
| 409 TEACHER_INACTIVE | Cannot invite inactive teacher |
| 409 TEACHER_LOGIN_CONFIGURED | Existing credentials; use operator recovery |
| 409 LOGIN_EMAIL_IN_USE | Email reserved by another invitation or credential |
| 413 PAYLOAD_TOO_LARGE | Body exceeds 4 KiB |
| 429 RATE_LIMITED | Activation limited; observe Retry-After |

Activation permits five invalid-token attempts per token per 15 minutes and 300
requests per direct peer per minute. Limits are process-local, capped at 10,000
buckets per map; run one replica with ingress throttling. Default invitation
lifetime is 24 hours. Replacement invalidates the old link.

## Postman sequence

1. Reimport both collections from postman/. Use a disposable test database.
2. Log in as admin and fetch current admin to refresh csrfToken. Create a teacher
   profile or select an existing active teacher and set teacherId.
3. Set teacherLoginEmail in a private local environment. Run Teacher login status.
4. Run Issue or replace teacher invitation. Privately copy setup_url. Do not save
   its response as a shared example. Issuing again invalidates the previous link.
5. Remove both role cookies. In the teacher collection, set invitationToken to
   the value after #token= and teacherPassword to the chosen password, privately.
6. Run Teacher activation. Expect 204. Run Teacher login using that email/password.
7. Request arrival, switch to admin to approve, then switch back to teacher to
   select a classroom and start/end a class. Forward only the intended role cookie.

The frontend setup page reads the fragment into memory and removes it from the
address bar. Opening the page must never consume the token. Submit activation
only after the teacher confirms a password. After success show normal login.
Do not send setup links to analytics, logs, shared environments or saved examples.
Browser UI and cookie-relay acceptance belongs to the separate frontend work.
