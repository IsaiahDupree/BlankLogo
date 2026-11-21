const test = require("node:test");
const assert = require("node:assert/strict");
const { legacyApiRewrites } = require("./legacy-api-rewrites.cjs");

const settings = {
  BLANKLOGO_LEGACY_API_HOST: "blank-logo-api.vercel.app",
  BLANKLOGO_LEGACY_API_ORIGIN: "https://blanklogo-api.onrender.com",
};

test("the existing site has no legacy rewrite until it is configured", () => {
  assert.deepEqual(legacyApiRewrites({}), []);
});

test("a configured rewrite matches only the exact legacy host", () => {
  const [rule] = legacyApiRewrites(settings);
  const matches = new RegExp(rule.has[0].value);
  assert.equal(matches.test("blank-logo-api.vercel.app"), true);
  assert.equal(matches.test("www.blanklogo.app"), false);
  assert.equal(matches.test("blank-logo-apiXvercelXapp"), false);
  assert.equal(matches.test("blank-logo-api.vercel.app.attacker.example"), false);
  assert.equal(rule.destination, "https://blanklogo-api.onrender.com/:path*");
});

test("incomplete or malformed configuration fails closed", () => {
  for (const env of [
    { BLANKLOGO_LEGACY_API_HOST: settings.BLANKLOGO_LEGACY_API_HOST },
    { BLANKLOGO_LEGACY_API_ORIGIN: settings.BLANKLOGO_LEGACY_API_ORIGIN },
    { ...settings, BLANKLOGO_LEGACY_API_HOST: "example.com/path" },
    { ...settings, BLANKLOGO_LEGACY_API_HOST: "other-api.vercel.app" },
    { ...settings, BLANKLOGO_LEGACY_API_ORIGIN: "http://example.com" },
    { ...settings, BLANKLOGO_LEGACY_API_ORIGIN: "https://user:pass@example.com" },
    { ...settings, BLANKLOGO_LEGACY_API_ORIGIN: "https://example.com/path" },
    { ...settings, BLANKLOGO_LEGACY_API_ORIGIN: "https://example.com?token=value" },
    { ...settings, BLANKLOGO_LEGACY_API_ORIGIN: "https://blank-logo-api.vercel.app" },
  ]) {
    assert.throws(() => legacyApiRewrites(env));
  }
});

test("the Next configuration includes the same host-specific rule", async () => {
  const previous = { ...process.env };
  try {
    Object.assign(process.env, settings);
    const config = require("./next.config.js");
    assert.deepEqual((await config.rewrites()).beforeFiles, legacyApiRewrites(settings));
  } finally {
    for (const key of Object.keys(settings)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
