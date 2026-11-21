const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");
const { createHash } = require("node:crypto");
const { getPathMatch } = require("next/dist/shared/lib/router/utils/path-match");
const { matchHas, prepareDestination } = require("next/dist/shared/lib/router/utils/prepare-destination");
const { proxyRequest } = require("next/dist/server/lib/router-utils/proxy-request");
const { legacyApiRewrites } = require("./legacy-api-rewrites.cjs");

test("Next's local proxy preserves method, query, authorization and a streamed upload", async () => {
  const upstream = http.createServer((req, res) => {
    const hash = createHash("sha256");
    let size = 0;
    req.on("data", (chunk) => { size += chunk.length; hash.update(chunk); });
    req.on("end", () => {
      res.writeHead(201, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
      res.end(JSON.stringify({ method: req.method, path: req.url, auth: req.headers.authorization, size, sha256: hash.digest("hex") }));
    });
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");

  const [rule] = legacyApiRewrites({
    BLANKLOGO_LEGACY_API_HOST: "blank-logo-api.vercel.app",
    BLANKLOGO_LEGACY_API_ORIGIN: "https://blanklogo-api.onrender.com",
  });
  const matchPath = getPathMatch(rule.source);
  const proxy = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const query = Object.fromEntries(url.searchParams);
    const path = matchPath(url.pathname);
    const host = matchHas(req, query, rule.has);
    if (!path || !host) return res.writeHead(404).end();
    const { parsedDestination } = prepareDestination({
      destination: rule.destination,
      params: { ...path, ...host },
      query,
      appendParamsToQuery: true,
    });
    // Keep this integration test entirely local; production still requires HTTPS.
    parsedDestination.protocol = "http:";
    parsedDestination.hostname = "127.0.0.1";
    parsedDestination.port = String(upstream.address().port);
    try {
      await proxyRequest(req, res, parsedDestination, undefined, undefined, 10000);
    } catch (error) {
      if (!res.headersSent) res.writeHead(500).end(String(error));
    }
  });
  proxy.listen(0, "127.0.0.1");
  await once(proxy, "listening");

  try {
    const payload = Buffer.alloc(6 * 1024 * 1024, 0x5a);
    const result = await new Promise((resolve, reject) => {
      const request = http.request({
        hostname: "127.0.0.1",
        port: proxy.address().port,
        path: "/api/v1/jobs/upload?mode=upload",
        method: "POST",
        headers: {
          Host: "blank-logo-api.vercel.app",
          Authorization: "Bearer local-integration-check",
          "Content-Type": "application/octet-stream",
          "Content-Length": payload.length,
        },
      }, (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => { body += chunk; });
        response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body }));
      });
      request.on("error", reject);
      request.end(payload);
    });

    assert.equal(result.status, 201);
    assert.equal(result.headers["access-control-allow-origin"], "*");
    const body = JSON.parse(result.body);
    assert.equal(body.method, "POST");
    assert.equal(body.path, "/api/v1/jobs/upload?mode=upload");
    assert.equal(body.auth, "Bearer local-integration-check");
    assert.equal(body.size, payload.length);
    assert.equal(body.sha256, createHash("sha256").update(payload).digest("hex"));
  } finally {
    await Promise.all([
      new Promise((resolve) => proxy.close(resolve)),
      new Promise((resolve) => upstream.close(resolve)),
    ]);
  }
});
