/**
 * Preserve the old API hostname when it is eventually assigned to the web
 * project. Leave the existing web host and all of its routes untouched.
 */
function legacyApiRewrites(env) {
  const host = (env.BLANKLOGO_LEGACY_API_HOST || "").trim().toLowerCase();
  const rawOrigin = (env.BLANKLOGO_LEGACY_API_ORIGIN || "").trim();

  if (!host && !rawOrigin) return [];
  if (!host || !rawOrigin) {
    throw new Error("Both BLANKLOGO_LEGACY_API_HOST and BLANKLOGO_LEGACY_API_ORIGIN are required");
  }
  if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/.test(host)) {
    throw new Error("BLANKLOGO_LEGACY_API_HOST must be a hostname without a port or path");
  }

  let origin;
  try {
    origin = new URL(rawOrigin);
  } catch {
    throw new Error("BLANKLOGO_LEGACY_API_ORIGIN must be a valid HTTPS origin");
  }
  if (
    origin.protocol !== "https:" ||
    origin.username || origin.password ||
    origin.pathname !== "/" || origin.search || origin.hash ||
    origin.hostname.toLowerCase() === host
  ) {
    throw new Error("BLANKLOGO_LEGACY_API_ORIGIN must be a distinct HTTPS origin without credentials, path, or query");
  }

  const exactHost = host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [{
    source: "/:path*",
    has: [{ type: "host", value: `^${exactHost}$` }],
    destination: `${origin.origin}/:path*`,
  }];
}

module.exports = { legacyApiRewrites };
