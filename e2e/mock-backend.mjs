// Synthetic contract server, used only by Playwright. No database credentials.
import { createServer } from "node:http";
import { randomBytes, createHmac } from "node:crypto";
const sessions = new Map();
const initial = "fixture passphrase for test";
let password = initial;
const origin = "http://localhost:3100";
const view = (token) => ({
  admin: {
    id: "11111111-1111-4111-8111-111111111111",
    email: "fixture@example.test",
    active: true,
  },
  expires_at: new Date(Date.now() + 28800000).toISOString(),
  csrf_token: createHmac("sha256", Buffer.from(token, "base64url"))
    .update("goodhands-csrf-v1")
    .digest("base64url"),
});
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json");
  const send = (status, data) => {
    res.statusCode = status;
    res.end(data ? JSON.stringify(data) : undefined);
  };
  const error = (status, code) =>
    send(status, { error: { code, message: code } });
  if (req.url === "/ready") return send(200, { status: "ready" });
  if (req.url === "/fixture/reset" && req.method === "POST") {
    password = initial;
    sessions.clear();
    return send(204);
  }
  if (req.url === "/fixture/expire" && req.method === "POST") {
    sessions.clear();
    return send(204);
  }
  if (req.headers["x-admin-key"] || req.headers.authorization)
    return error(400, "VALIDATION_ERROR");
  // Verify that the gateway never forwards unrelated browser cookies/headers.
  if (
    req.headers.cookie &&
    !/^goodhands_admin_dev=[A-Za-z0-9_-]{43}$/.test(req.headers.cookie)
  )
    return error(400, "VALIDATION_ERROR");
  if (req.method !== "GET" && req.headers.origin !== origin)
    return error(403, "CSRF_INVALID");
  let body = {};
  let text = "";
  for await (const chunk of req) text += chunk;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      return error(400, "VALIDATION_ERROR");
    }
  }
  const cookie = (token, remove = false) =>
    res.setHeader(
      "Set-Cookie",
      `goodhands_admin_dev=${remove ? "" : token}; Path=/; Expires=${new Date(remove ? 1000 : Date.now() + 28800000).toUTCString()}; Max-Age=${remove ? 0 : 28800}; HttpOnly; SameSite=Lax`,
    );
  if (req.url === "/api/v1/auth/login" && req.method === "POST") {
    if (body.email === "limited@example.test") {
      res.setHeader("Retry-After", "60");
      return error(429, "RATE_LIMITED");
    }
    if (body.email !== "fixture@example.test" || body.password !== password)
      return error(401, "INVALID_CREDENTIALS");
    const token = randomBytes(32).toString("base64url");
    sessions.set(token, true);
    cookie(token);
    return send(200, view(token));
  }
  const token = req.headers.cookie?.split("=")[1];
  if (!token || !sessions.has(token)) {
    if (req.url?.endsWith("logout")) cookie("", true);
    return error(401, "UNAUTHORIZED");
  }
  if (req.url === "/api/v1/auth/me" && req.method === "GET")
    return send(200, view(token));
  if (req.headers["x-csrf-token"] !== view(token).csrf_token)
    return error(403, "CSRF_INVALID");
  if (req.url === "/api/v1/auth/logout" && req.method === "POST") {
    sessions.delete(token);
    cookie("", true);
    return send(204);
  }
  if (req.url === "/api/v1/auth/password" && req.method === "POST") {
    if (body.current_password !== password)
      return error(401, "INVALID_CREDENTIALS");
    password = body.new_password;
    sessions.clear();
    cookie("", true);
    return send(204);
  }
  return error(404, "NOT_FOUND");
}).listen(3101, "127.0.0.1");
