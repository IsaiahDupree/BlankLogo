const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");
const { defaultConfig } = require("next/dist/server/config-shared");
const loadCustomRoutes = require("next/dist/lib/load-custom-routes").default;
const { getPathMatch } = require("next/dist/shared/lib/router/utils/path-match");
const { matchHas, prepareDestination } = require("next/dist/shared/lib/router/utils/prepare-destination");

test("Next matches only the legacy host and preserves API paths and queries", async () => {
  const names = ["BLANKLOGO_LEGACY_API_HOST", "BLANKLOGO_LEGACY_API_ORIGIN"];
  const saved = names.map((name) => process.env[name]);
  process.env.BLANKLOGO_LEGACY_API_HOST = "blank-logo-api.vercel.app";
  process.env.BLANKLOGO_LEGACY_API_ORIGIN = "https://blanklogo-api.onrender.com";

  let server;
  try {
    const config = require("./next.config.js");
    const routes = await loadCustomRoutes({ ...defaultConfig, ...config });
    assert.equal(routes.rewrites.beforeFiles.length, 1);
    const rule = routes.rewrites.beforeFiles[0];
    const matchPath = getPathMatch(rule.source);

    // Use genuine local HTTP requests and the installed Next routing functions.
    // This tests route resolution; it does not claim to test Vercel's proxy.
    server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://localhost");
      const query = Object.fromEntries(url.searchParams);
      const path = matchPath(url.pathname);
      const host = matchHas(req, query, rule.has);
      if (!path || !host) {
        res.writeHead(404).end();
        return;
      }
      const result = prepareDestination({
        destination: rule.destination,
        params: { ...path, ...host },
        query,
        appendParamsToQuery: true,
      });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ method: req.method, ...result.parsedDestination }));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const request = (path, host, method = "GET") => new Promise((resolve, reject) => {
      const req = http.request({ hostname: "127.0.0.1", port: server.address().port, path, method, headers: { Host: host } }, (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { body += chunk; });
        res.on("end", () => resolve({ status: res.statusCode, body }));
      });
      req.on("error", reject);
      req.end();
    });

    const api = await request("/api/v1/jobs/job-123?view=full", "blank-logo-api.vercel.app", "POST");
    assert.equal(api.status, 200);
    const destination = JSON.parse(api.body);
    assert.equal(destination.method, "POST");
    assert.equal(destination.protocol, "https:");
    assert.equal(destination.hostname, "blanklogo-api.onrender.com");
    assert.equal(destination.pathname, "/api/v1/jobs/job-123");
    assert.equal(destination.query.view, "full");

    for (const host of ["www.blanklogo.app", "blank-logo-api.vercel.app.attacker.example"]) {
      const response = await request("/api/v1/jobs", host);
      assert.equal(response.status, 404);
    }
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    names.forEach((name, index) => {
      if (saved[index] === undefined) delete process.env[name];
      else process.env[name] = saved[index];
    });
  }
});
