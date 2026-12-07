type Environment = Record<string, string | undefined>;

function parseUrl(value: string, setting: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${setting} must be a valid URL.`);
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      `${setting} must be an HTTP(S) URL without credentials, query or fragment.`,
    );
  }
  return url;
}

export function readServerEnv(source: Environment) {
  const production = source.NODE_ENV === "production";
  if (
    production &&
    (!source.GOODHANDS_API_BASE_URL || !source.GOODHANDS_ADMIN_ORIGIN)
  ) {
    throw new Error(
      "Production requires GOODHANDS_API_BASE_URL and GOODHANDS_ADMIN_ORIGIN.",
    );
  }
  const api = parseUrl(
    source.GOODHANDS_API_BASE_URL ?? "http://127.0.0.1:8080",
    "GOODHANDS_API_BASE_URL",
  );
  if (api.pathname !== "/") {
    throw new Error(
      "GOODHANDS_API_BASE_URL must be an origin without an API path.",
    );
  }
  const originValue = source.GOODHANDS_ADMIN_ORIGIN ?? "http://localhost:3000";
  const origin = parseUrl(originValue, "GOODHANDS_ADMIN_ORIGIN");
  if (origin.origin !== originValue) {
    throw new Error(
      "GOODHANDS_ADMIN_ORIGIN must be an exact origin without a trailing slash or path.",
    );
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(
    origin.hostname,
  );
  if (origin.protocol !== "https:" && (production || !loopback)) {
    throw new Error(
      "GOODHANDS_ADMIN_ORIGIN requires HTTPS except for loopback development.",
    );
  }
  const timeout = source.GOODHANDS_API_TIMEOUT_MS ?? "7000";
  if (
    !/^\d+$/.test(timeout) ||
    Number(timeout) < 100 ||
    Number(timeout) > 30000
  ) {
    throw new Error(
      "GOODHANDS_API_TIMEOUT_MS must be an integer from 100 to 30000.",
    );
  }
  const adminCookieSecure = origin.protocol === "https:";
  return {
    adminCookieName: adminCookieSecure
      ? "__Host-goodhands_admin"
      : "goodhands_admin_dev",
    adminCookieSecure,
    apiBaseUrl: api.origin,
    adminOrigin: origin.origin,
    apiTimeoutMs: Number(timeout),
  };
}
