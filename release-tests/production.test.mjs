import assert from "node:assert/strict";
import { test } from "node:test";
import { spawn, execFileSync } from "node:child_process";
import { createServer as httpServer, request as httpRequest } from "node:http";
import { createServer as httpsServer } from "node:https";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { chromium, expect } from "@playwright/test";

async function freePort() {
  const server = httpServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}
async function stop(child) {
  if (child.exitCode !== null || child.signalCode) return;
  const exited = once(child, "exit");
  child.kill("SIGTERM");
  const timer = setTimeout(() => child.kill("SIGKILL"), 10000);
  try {
    await exited;
  } finally {
    clearTimeout(timer);
  }
}
async function ready(url, child) {
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null)
      throw Error("Isolated test process exited before readiness.");
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) return;
    } catch {
      /* Startup may still be in progress. */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw Error("Isolated test process did not become ready.");
}

test(
  "production HTTPS cookie relay, guarded business action, password revocation and logout",
  { timeout: 120000 },
  async () => {
    const temp = await mkdtemp(join(tmpdir(), "goodhands-production-"));
    const children = [];
    let proxy, browser;
    try {
      execFileSync(
        "openssl",
        [
          "req",
          "-x509",
          "-newkey",
          "rsa:2048",
          "-nodes",
          "-days",
          "1",
          "-keyout",
          join(temp, "key.pem"),
          "-out",
          join(temp, "cert.pem"),
          "-subj",
          "/CN=127.0.0.1",
          "-addext",
          "subjectAltName=IP:127.0.0.1",
        ],
        { stdio: "ignore", timeout: 15000 },
      );
      const frontendPort = await freePort(),
        backendPort = await freePort();
      proxy = httpsServer(
        {
          key: await readFile(join(temp, "key.pem")),
          cert: await readFile(join(temp, "cert.pem")),
        },
        (req, res) => {
          const upstream = httpRequest(
            {
              hostname: "127.0.0.1",
              port: frontendPort,
              path: req.url,
              method: req.method,
              headers: {
                ...req.headers,
                host: req.headers.host,
                "x-forwarded-proto": "https",
              },
            },
            (received) => {
              res.writeHead(received.statusCode, received.headers);
              received.pipe(res);
            },
          );
          upstream.on("error", () => {
            if (!res.headersSent) res.writeHead(502);
            res.end();
          });
          res.on("close", () => upstream.destroy());
          req.pipe(upstream);
        },
      );
      proxy.listen(0, "127.0.0.1");
      await once(proxy, "listening");
      const origin = `https://127.0.0.1:${proxy.address().port}`;
      const backend = `http://127.0.0.1:${backendPort}`;
      // These are isolated fixture processes. No credentials or database from the user's environment are used.
      const service = spawn(process.execPath, ["e2e/mock-backend.mjs"], {
        env: {
          ...process.env,
          GOODHANDS_FIXTURE_PORT: String(backendPort),
          GOODHANDS_FIXTURE_ORIGIN: origin,
        },
        stdio: "ignore",
      });
      children.push(service);
      await ready(backend + "/ready", service);
      const frontend = spawn(
        process.execPath,
        [
          "node_modules/next/dist/bin/next",
          "start",
          "--hostname",
          "127.0.0.1",
          "--port",
          String(frontendPort),
        ],
        {
          env: {
            ...process.env,
            NODE_ENV: "production",
            GOODHANDS_E2E: "0",
            GOODHANDS_API_BASE_URL: backend,
            GOODHANDS_ADMIN_ORIGIN: origin,
            NEXT_TELEMETRY_DISABLED: "1",
          },
          stdio: "ignore",
        },
      );
      children.push(frontend);
      await ready(`http://127.0.0.1:${frontendPort}/admin/login`, frontend);
      browser = await chromium.launch({
        ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
          ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
          : {}),
      });
      // Certificate trust is bypassed only for this ephemeral loopback test certificate.
      const context = await browser.newContext({
        baseURL: origin,
        ignoreHTTPSErrors: true,
      });
      const page = await context.newPage();
      await page.goto("/admin/reports/daily");
      await expect(page).toHaveURL(/\/login/);
      await page
        .getByLabel("Email", { exact: true })
        .fill("fixture@example.test");
      await page
        .getByLabel("Password", { exact: true })
        .fill("fixture passphrase for test");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "School overview" }),
      ).toBeVisible();
      const original = (await context.cookies()).find(
        (c) => c.name === "__Host-goodhands_admin",
      );
      assert.ok(original);
      assert.equal(original.secure, true);
      assert.equal(original.httpOnly, true);
      assert.equal(original.sameSite, "Lax");
      assert.equal(original.path, "/");
      assert.equal(original.domain, "127.0.0.1");
      assert.ok(
        !(await page.evaluate(() => document.cookie)).includes(
          "goodhands_admin",
        ),
      );
      await context.addCookies([
        { name: "goodhands_teacher_dev", value: "foreign", url: origin },
        { name: "unrelated", value: "private", url: origin },
      ]);
      const health = await context.request.get("/admin/api/health");
      assert.equal(health.status(), 200);
      assert.deepEqual(await health.json(), { status: "ready" });
      const me = await context.request.get("/admin/api/backend/v1/auth/me");
      assert.equal(me.status(), 200);
      assert.equal(me.headers()["cache-control"], "no-store");
      const session = await me.json();
      assert.equal(
        (
          await context.request.post("/admin/api/backend/v1/admin/classrooms", {
            headers: { Origin: origin },
            data: { code: "NO-CSRF" },
          })
        ).status(),
        403,
      );
      assert.equal(
        (
          await context.request.post("/admin/api/backend/v1/admin/classrooms", {
            headers: {
              Origin: "https://foreign.example.test",
              "X-CSRF-Token": session.csrf_token,
            },
            data: { code: "BAD-ORIGIN" },
          })
        ).status(),
        403,
      );
      await page.goto("/admin/classrooms/new");
      await page
        .getByLabel("Classroom code", { exact: true })
        .fill("HTTPS-001");
      await page
        .getByRole("button", { name: "Save classroom", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "HTTPS-001", exact: true }),
      ).toBeVisible();
      await page.goto("/admin/reports/daily");
      const response = await context.request.get("/admin/reports/daily");
      assert.match(response.headers()["cache-control"], /no-store/);
      assert.equal(response.headers()["x-frame-options"], "DENY");
      await page.goto("/admin/password");
      await page
        .getByLabel("Current password", { exact: true })
        .fill("fixture passphrase for test");
      await page
        .getByLabel("New password", { exact: true })
        .fill("replacement passphrase for test");
      await page
        .getByLabel("Confirm new password", { exact: true })
        .fill("replacement passphrase for test");
      await page
        .getByRole("button", { name: "Change password", exact: true })
        .click();
      await expect(page).toHaveURL(/reason=password-changed/);
      assert.ok(
        !(await context.cookies()).some(
          (c) => c.name === "__Host-goodhands_admin",
        ),
      );
      assert.equal(
        (
          await context.request.get("/admin/api/backend/v1/auth/me", {
            headers: { Cookie: `__Host-goodhands_admin=${original.value}` },
          })
        ).status(),
        401,
      );
      await page
        .getByLabel("Email", { exact: true })
        .fill("fixture@example.test");
      await page
        .getByLabel("Password", { exact: true })
        .fill("replacement passphrase for test");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "School overview" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Sign out", exact: true }).click();
      await expect(page).toHaveURL(/reason=signed-out/);
      assert.ok(
        !(await context.cookies()).some(
          (c) => c.name === "__Host-goodhands_admin",
        ),
      );
      await page.goto("/admin/classrooms");
      await expect(page).toHaveURL(/\/login/);
      assert.equal(
        (
          await context.request.get("/admin/api/backend/v1/admin/classrooms")
        ).status(),
        401,
      );
    } finally {
      await browser?.close();
      if (proxy) {
        proxy.closeAllConnections();
        await new Promise((resolve) => proxy.close(resolve));
      }
      for (const child of children.reverse()) await stop(child);
      await rm(temp, { recursive: true, force: true });
    }
  },
);

test("compiled browser scripts contain no server configuration or admin-key identifiers", async () => {
  const { readdir } = await import("node:fs/promises");
  let scripts = 0;
  async function inspect(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await inspect(path);
      else if (entry.name.endsWith(".js")) {
        scripts++;
        const source = await readFile(path, "utf8");
        assert.ok(
          !/GOODHANDS_API_BASE_URL|GOODHANDS_ADMIN_ORIGIN|ADMIN_API_KEY|DATABASE_URL|RUNTIME_DB_PASSWORD|X-Admin-Key/i.test(
            source,
          ),
          `Server configuration identifier found in ${path}`,
        );
      }
    }
  }
  await inspect(".next/static");
  assert.ok(
    scripts > 0,
    "A production build must exist before scanning browser scripts.",
  );
});
