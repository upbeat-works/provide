import assert from 'node:assert/strict';
import test from 'node:test';

test('the dev proxy serves the shared modules needed by the scoreboard map', { skip: !process.env.COMPOSE_URL }, async () => {
  const entry = await fetch(new URL('/src/lib/maps/map-embed.js', process.env.COMPOSE_URL));
  assert.equal(entry.status, 200);
  const imports = [...(await entry.text()).matchAll(/from ['"](\/api\/[^'"]+)['"]/g)];
  assert.ok(imports.length > 0);
  for (const [, path] of imports) {
    const response = await fetch(new URL(path, entry.url));
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type'), /javascript/, path);
  }
});
