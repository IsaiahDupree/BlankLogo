// Runs only after an actual build on Orion, inside an isolated network namespace.
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const path = require("node:path");
const { once } = require("node:events");
const { Readable } = require("node:stream");
const { getMiddlewareRouteMatcher } = require("next/dist/shared/lib/router/utils/middleware-route-matcher");

test("built app routes legacy preflights and uploads directly to the real local upstream", { timeout: 180000 }, async () => {
  const key = process.env.BLANKLOGO_SMOKE_TLS_KEY;
  const cert = process.env.BLANKLOGO_SMOKE_TLS_CERT;
  if (!key || !cert) throw new Error("This integration test requires the isolated Orion build harness");
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, ".next/server/middleware-manifest.json"), "utf8"));
  const match = getMiddlewareRouteMatcher(manifest.middleware["/"].matchers);
  const reqFor = (host) => ({ headers: { host } });
  assert.equal(match("/api/v1/jobs/upload", reqFor("blank-logo-api.vercel.app"), {}), false);
  assert.equal(match("/api/v1/jobs/upload", reqFor("BLANK-LOGO-API.VERCEL.APP:13939"), {}), false);
  assert.equal(match("/api/v1/jobs/upload", reqFor("www.blanklogo.app"), {}), true);
  assert.equal(match("/api/v1/jobs/upload", reqFor("blank-logo-api.vercel.app.attacker.example"), {}), true);

  const requests = [];
  const upstream = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
    const hash = createHash("sha256");
    let bytes = 0;
    req.on("data", (chunk) => { hash.update(chunk); bytes += chunk.length; });
    req.on("end", () => {
      requests.push({ method: req.method, url: req.url, authorization: req.headers.authorization,
        digest: hash.digest("hex"), bytes });
      res.writeHead(req.method === "OPTIONS" ? 204 : 201, {
        "access-control-allow-origin": "https://client.example",
        "access-control-allow-methods": "POST, OPTIONS",
        "x-blanklogo-test-upstream": "reached",
      });
      res.end();
    });
  });
  upstream.listen(18443, "127.0.0.1");
  await once(upstream, "listening");
  const nextBin = require.resolve("next/dist/bin/next");
  const app = spawn(process.execPath, [nextBin, "start", "--hostname", "127.0.0.1", "--port", "13939"], {
    cwd: __dirname,
    env: { ...process.env, NODE_EXTRA_CA_CERTS: cert },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  app.stdout.on("data", (data) => { output += data.toString(); });
  app.stderr.on("data", (data) => { output += data.toString(); });
  const request = (method, host, body = Buffer.alloc(0)) => new Promise((resolve, reject) => {
    const size = typeof body === "number" ? body : body.length;
    const r = http.request({ hostname: "127.0.0.1", port: 13939, path: "/api/v1/jobs/upload?check=one",
      method, headers: { host, authorization: "Bearer local-test", "content-length": size,
        origin: "https://client.example", "access-control-request-method": "POST" } }, (res) => {
      res.resume(); res.on("end", () => resolve({ status: res.statusCode, headers: res.headers }));
    });
    r.on("error", reject);
    if (typeof body !== "number") { r.end(body); return; }
    const chunk = Buffer.alloc(1024 * 1024, 0x53);
    const stream = Readable.from((function* () {
      for (let remaining = body; remaining > 0; remaining -= chunk.length) {
        yield chunk.subarray(0, Math.min(remaining, chunk.length));
      }
    })());
    stream.on("error", reject); stream.pipe(r);
  });
  try {
    const deadline = Date.now() + 30000;
    while (!output.includes("Ready")) {
      if (app.exitCode !== null || Date.now() > deadline) throw new Error(`Next server did not start: ${output}`);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const preflight = await request("OPTIONS", "blank-logo-api.vercel.app");
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers["x-blanklogo-test-upstream"], "reached");
    assert.equal(preflight.headers["access-control-allow-origin"], "https://client.example");

    const body = Buffer.alloc(6 * 1024 * 1024, 0x53);
    const upload = await request("POST", "blank-logo-api.vercel.app", body);
    assert.equal(upload.status, 201);
    assert.equal(upload.headers["x-blanklogo-test-upstream"], "reached");
    assert.equal(requests.length, 2);
    assert.deepEqual(requests[1], { method: "POST", url: "/api/v1/jobs/upload?check=one",
      authorization: "Bearer local-test", bytes: body.length,
      digest: createHash("sha256").update(body).digest("hex") });

    // Stream the API's full 500 MiB file ceiling without allocating it in RAM.
    // This tests the local proxy, not Vercel's deployed request-body limit.
    const size = 500 * 1024 * 1024;
    const chunk = Buffer.alloc(1024 * 1024, 0x53);
    const expected = createHash("sha256");
    for (let i = 0; i < 500; i++) expected.update(chunk);
    const large = await request("POST", "blank-logo-api.vercel.app", size);
    assert.equal(large.status, 201);
    assert.equal(large.headers["x-blanklogo-test-upstream"], "reached");
    assert.equal(requests.length, 3);
    assert.equal(requests[2].bytes, size);
    assert.equal(requests[2].digest, expected.digest("hex"));
  } catch (error) {
    error.message += `\nNext server output:\n${output}`;
    throw error;
  } finally {
    app.kill("SIGTERM");
    if (app.exitCode === null) await once(app, "exit");
    await new Promise((resolve) => upstream.close(resolve));
  }
});
