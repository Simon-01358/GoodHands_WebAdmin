# Render deployment and release acceptance

Updated 2026-12-15. Selected provider: Render. Selected canonical origin:
`https://goodhands.raphael.click`. The admin app is built with Next.js `basePath: "/admin"`. Nothing has been deployed by this work. The backend and
database currently run only on the owner's machine.

## Deployment order

1. Deploy PostgreSQL and Go using the backend repository's operator procedure.
   Apply schema 11 and restricted runtime grants there, with a backup and readiness
   check. Frontend startup never connects to the database or runs migrations.
2. Obtain the deployed Go internal origin or trusted HTTPS origin. Do not use
   `127.0.0.1:8080` on Render to address the laptop's backend. Use private networking
   when the services share an appropriate Render network; keep database and
   operator credentials out of this admin service.
3. Review `render.yaml`, connect the admin repository in Render and choose the
   compute plan and region compatible with the backend. This is a Node web service
   because it requires server-side auth and API handlers. [Render Next.js guide](https://render.com/docs/deploy-nextjs-app).
4. Set `GOODHANDS_API_BASE_URL` to the deployed Go origin without `/api/v1`.
   The Blueprint supplies the exact canonical browser origin, Node 24, public
   timezone/name and manual deploy mode. Build with `npm ci --include=dev && npm run
   build`; start with `npm start`. The existing start command listens on `0.0.0.0`
   and Next honors Render's `PORT`. [Web service requirements](https://render.com/docs/web-services).
5. Add/verify `goodhands.raphael.click` on the admin service, then apply the exact DNS values
   shown in Render's dashboard at the DNS provider. Check existing DNS records
   before replacing anything. Render manages the custom-domain TLS certificate;
   verify HTTPS is ready before login. Use the canonical root domain for all auth,
   rather than its www or onrender alias. [Custom domains](https://render.com/docs/custom-domains).
6. `/admin/api/health` returns only `{"status":"ready"}` with 200 when Go `/ready` is ready,
   or `{"status":"unavailable"}` with 503. The no-store probe uses no incoming
   credentials, rejects redirects, and times out within three seconds. It does not
   establish successful admin login. The Blueprint uses this route for readiness.
   [Render health checks](https://render.com/docs/health-checks).
7. Run the deployed acceptance checklist below with disposable, approved test
   records. Record service/revision, browser/device, date and actual result. Do
   not mark the entire F6 milestone complete based on a build or fixture run.

The Blueprint disables automatic deploys so a push alone does not publish a new
version. No Render resources, DNS entries or production secrets are created by
adding these files. Validate the Blueprint through Render before provisioning;
local formatting is not a Render API validation. [Blueprint reference](https://render.com/docs/blueprint-spec).

## Exact frontend and backend settings

| Service | Setting | Production value |
| --- | --- | --- |
| Admin | `GOODHANDS_ADMIN_ORIGIN` | `https://goodhands.raphael.click` |
| Admin | `GOODHANDS_API_BASE_URL` | Deployed Go origin supplied in Render; private HTTP or trusted HTTPS |
| Admin | `GOODHANDS_API_TIMEOUT_MS` | `7000` |
| Admin | `NEXT_PUBLIC_SCHOOL_TZ` | `Asia/Vientiane` |
| Admin | `NEXT_PUBLIC_SCHOOL_NAME` | `Good Hands Laos` |
| Go | `ADMIN_AUTH_ORIGIN` | `https://goodhands.raphael.click` |
| Go | `TEACHER_AUTH_ORIGIN` | `https://goodhands.raphael.click` |
| Go | `ADMIN_AUTH_COOKIE_SECURE`, `TEACHER_AUTH_COOKIE_SECURE` | `true` |
| Go | `ADMIN_AUTH_LOGIN_SINGLE_REPLICA`, `TEACHER_AUTH_LOGIN_SINGLE_REPLICA` | `true`; keep one Go replica |
| Go | `TEACHER_ONBOARDING_URL` | `https://goodhands.raphael.click/teacher/activate`, once the teacher page is available |
| Go | `SCHOOL_TZ` | `Asia/Vientiane` |
| Go | `KIOSK_ROUTES_ENABLED` | `false` |

Public settings are compiled into browser bundles; rebuild after changing them.
The production admin cookie is `__Host-goodhands_admin`, host-only, Secure,
HttpOnly, SameSite=Lax, Path=/, with an eight-hour maximum age. Match the backend's
default eight-hour absolute and 30-minute idle session policy. This frontend's idle
guard currently assumes 30 minutes; coordinate code/config changes before choosing
a different backend policy. No frontend API key, database URL or teacher password
belongs in the environment.

## Teacher portal address and shared origin

A portal URL is its browser address, not its product name. The intended paths are
`https://goodhands.raphael.click/admin` for administrators and
`https://goodhands.raphael.click/teacher` for teachers. These are separate frontend projects.
This admin deployment supplies the admin paths only.

Backend revision `a7ad5b56ffe11d876b5e3e23a7994e980b03b6f9` checks that admin and
teacher origins and secure-cookie modes match (`config/admin_auth.go`). It also
requires invitation activation URLs to use that same origin. Two independent
onrender addresses, different ports, or admin/teacher subdomains do not meet this
contract.

To host both projects under the intended origin, first coordinate a single public
routing layer and the teacher deployment. It must route `/teacher` and
`/api/backend/v1/teacher/*` to the teacher app, admin paths and other allowlisted
API paths to the admin app, and keep each app's Next.js static assets and RSC
navigation working without collisions. Two Next.js apps both using `/_next` need
an agreed asset/base-path strategy and browser tests. This repository does not
silently install a generic proxy or claim Render provides path splitting for two
web services. Moving the custom domain to a routing service is a separate reviewed
change. An alternative requires a coordinated backend contract change before
using distinct origins.

The adjacent teacher checkout was inspected read-only: it has no activation page
and still submits `room` text instead of selecting an active `classroom_id`.
Invitation activation and the complete classroom-based journey therefore need
teacher-portal work before cross-portal release. Do not implement those teacher
features in this admin repository.

## Ingress, privacy and operations

- Preserve the original browser Origin unchanged through trusted ingress; strip
  untrusted forwarded identity headers. Browser calls use only the same-origin
  allowlisted gateway. Go independently validates its role session and mutation
  CSRF; never add a shared-key fallback.
- Put upstream services behind trusted network/HTTPS transport. Keep one Go
  replica because login rate buckets are in process. Apply ingress rate/body and
  connection limits in the chosen ingress product; the Blueprint does not claim
  to install a WAF or shared limiter. Go limits are five failed/in-flight attempts
  per canonical email per 15 minutes and 300 per direct peer per minute, with
  Retry-After. The peer is usually the frontend gateway; forwarded client IPs do
  not change Go's peer identity.
- Gateways stream-limit writes to 4096 bytes. Production ingress must preserve
  valid JSON up to that size and block oversized/slow requests. Protected pages,
  API responses and health probes must remain uncached by any CDN or proxy.
- Do not log request/response bodies, Cookie, Set-Cookie, CSRF headers, passwords
  or invitation fragments. Do not record real activation links in HAR files,
  traces, screenshots or analytics. CI browser artifacts contain synthetic fixture
  data only and expire after seven days.
- On failure, keep the previous known-good frontend release and its configuration
  available. Roll back code and corresponding environment together, then recheck
  readiness, sign-in, protected reads and sign-out. Never roll back or reset the
  database from the frontend. Backend schema rollback requires its own operator
  plan and backup validation.
- For compromised access, a backend operator runs `go run ./cmd/dbtool admin
  revoke-all --email ADDRESS` in the backend's operator environment, or uses its
  reset/deactivation procedure. Passwords use hidden prompts. Runtime/frontend
  credentials cannot perform operator actions. Keep attendance history intact;
  session revocation does not close teaching classes.

## Acceptance checklist and evidence boundaries

| Check | Local evidence | Still required |
| --- | --- | --- |
| Admin auth, cookie selection, Origin/CSRF, strict JSON, expiry/logout/password revocation | Unit and isolated browser suites | Repeat against deployed Go and HTTPS ingress |
| Classroom CRUD, approvals, reports, recovery, conflicts, pagination and offline feedback | Synthetic browser workflows | Disposable real Go/PostgreSQL workflow |
| Production HTTPS cookie issuance/deletion, protected classroom write, revocation and health failure | `npm run test:production`, with ephemeral loopback TLS and fixture Go substitute | Real domain/TLS, trusted network, browser/device acceptance |
| Backend availability and unauthenticated access | `npm run verify:backend` performs only credential-free GET probes | Authenticated integration and deployed readiness |
| Teacher invite replacement, activation/login, arrival, start/end and admin recovery | Backend contracts plus admin-side fixture tests | Updated teacher frontend and shared-origin routing |
| Node 24 checks and CI | See dated results in `../PLAN.md`; workflow configured | Successful remote CI run for the release commit |
| Deployment and rollback | Blueprint and operator runbook prepared | Render resources, DNS/TLS, ingress controls and rollback drill |

Deployed acceptance must include:

1. Sign in through `/admin/login`; verify secure cookie flags, reload restoration,
   backend-derived identity and protected daily/classroom reads.
2. Create a disposable teacher/classroom, issue and replace invitations; verify
   old-link rejection and new-link activation in the teacher portal. Never send
   the setup token to admin APIs or browser storage.
3. Log in as the teacher, request arrival, physically verify and approve as admin,
   start/end by classroom UUID, and inspect completed backend minutes in reports.
4. Leave another class open, deactivate that teacher, verify the revoked teacher
   session fails, recover the class with an admin reason and confirm original
   date/room snapshots. Do not reactivate or backdate it as a shortcut.
5. Test role isolation with separate cookie contexts, expired sessions, competing
   approvals/closures, rejected arrival re-request, history bounds/pagination and
   mobile keyboard/dialog focus. Check errors, reconnect and reduced motion.
6. Sign out and change a disposable admin password; old cookies must fail on both
   page and API requests. Repeat in supported desktop browsers and a real phone
   over trusted HTTPS. Do not change the owner's real password for a test.
7. Inspect logs/cache policy and perform a frontend rollback/redeploy drill. Record
   the exact frontend/backend/teacher revisions and the remote CI run URL.

## Running the release checks locally

Use Node 24 and install the lockfile dependencies, Chromium and OpenSSL. Build
first with explicit production settings, then run the fixture suites:

```bash
npm run lint
npm run typecheck
npm test
npm run format:check
GOODHANDS_API_BASE_URL=http://127.0.0.1:8080 GOODHANDS_ADMIN_ORIGIN=https://goodhands.raphael.click npm run build
npm run test:e2e
npm run test:production
npm run verify:backend
```

The production test uses temporary loopback ports, a one-day self-signed TLS
certificate and synthetic fixture accounts; certificate trust is bypassed only
inside that test browser context. It removes its keys and stops its processes in
cleanup. It does not launch or migrate PostgreSQL. `verify:backend` sends only
GET requests and no credentials; choose another Go origin with
`GOODHANDS_API_BASE_URL`. Never point fixture mutation tests at live school data.
