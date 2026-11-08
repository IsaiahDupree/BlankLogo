import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import { analyticsId, pageViewProperties } from '../apps/web/src/lib/analytics-config.ts';

const layout = fs.readFileSync(new URL('../apps/web/src/app/layout.tsx', import.meta.url), 'utf8');

// Evaluate the actual TSX template, then compile its generated JavaScript.
// No provider/network mocks and no execution of the tracking script.
function renderedScript(id, values) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const body = layout.match(new RegExp(`<Script id="${escaped}"[\\s\\S]*?\\{\x60([\\s\\S]*?)\x60\\}`))?.[1];
  assert.ok(body, `Missing actual ${id} template`);
  const result = new Function(...Object.keys(values), `return \x60${body}\x60`)(...Object.values(values));
  new vm.Script(result);
  return result;
}

test('Meta template compiles with the newline configuration that broke production', () => {
  const raw = '123456789012345\n';
  assert.throws(() => new vm.Script(`fbq('init', '${raw}');`), SyntaxError);
  const id = analyticsId(raw, 'meta');
  assert.equal(id, '123456789012345');
  const script = renderedScript('meta-pixel', { META_PIXEL_ID: id });
  assert.ok(script.includes(`fbq('init', ${JSON.stringify(id)});`));
});

test('invalid public IDs cannot enter either inline tag', () => {
  for (const value of [undefined, '', '  ', "123');alert(1);//", '123\n456', '</script>']) {
    assert.equal(analyticsId(value, 'meta'), undefined);
    assert.equal(analyticsId(value, 'ga4'), undefined);
  }
  assert.equal(analyticsId('G-XXXXXXXXXX', 'ga4'), undefined);
});

test('configured GA4 template compiles after whitespace normalization', () => {
  const id = analyticsId(' G-ABC1234567\r\n', 'ga4');
  assert.equal(id, 'G-ABC1234567');
  renderedScript('google-analytics', { GA_MEASUREMENT_ID: id });
});

test('relative Next routes retain absolute URLs, query tags and an explicit definition', () => {
  const result = pageViewProperties('/pricing?utm_source=codex_qa', 'https://www.blanklogo.app/');
  assert.equal(result.$current_url, 'https://www.blanklogo.app/pricing?utm_source=codex_qa');
  assert.equal(result.$pathname, '/pricing');
  assert.equal(result.measurement_definition, 'blanklogo.pageview.v2');
  assert.equal(pageViewProperties(undefined, 'https://www.blanklogo.app/?a=1').$current_url, 'https://www.blanklogo.app/?a=1');
  assert.throws(() => pageViewProperties('javascript:alert(1)', 'https://www.blanklogo.app/'));
});
