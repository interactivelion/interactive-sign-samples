'use strict';
// Offline tests: a local server checks each request's signature by recomputing it independently,
// and the webhook verifier is checked against a delivery signed the way Interactive Sign signs one.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const { InteractiveSignClient, InteractiveSignError, verifyWebhook } = require('../src');

const KEY = 'isk_test_example';
const SECRET = 'example-secret-for-tests-only';

function startServer() {
  const seen = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const h = req.headers;
      const payload = Buffer.concat([
        Buffer.from([h['x-is-timestamp'], h['x-is-nonce'], req.method, req.url].join('\n') + '\n'), body]);
      const expected = crypto.createHmac('sha256', SECRET).update(payload).digest('hex');
      seen.push({ method: req.method, url: req.url, body: body.toString(), ok: h['x-is-signature'] === expected, key: h['x-is-key'] });
      if (req.url.endsWith('/missing')) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: { code: 'not_found', message: 'Not found.' } }));
      }
      res.writeHead(h['x-is-signature'] === expected ? 200 : 401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, seen, base: `http://127.0.0.1:${server.address().port}/api/v1` })));
}

test('signs GET with query and POST with body', async () => {
  const { server, seen, base } = await startServer();
  try {
    const c = new InteractiveSignClient({ keyId: KEY, secret: SECRET, baseUrl: base });
    await c.listEnvelopes({ status: 'Sent', top: 5 });
    await c.createEnvelope({ subject: 'Héllo', recipients: [] }, { idempotencyKey: 'k1' });
    await c.deleteWebhookEndpoint('abc');
    assert.strictEqual(seen.length, 3);
    for (const s of seen) { assert.ok(s.ok, 'signature matches for ' + s.method + ' ' + s.url); assert.strictEqual(s.key, KEY); }
    assert.strictEqual(seen[0].url, '/api/v1/envelopes?status=Sent&top=5');
  } finally { server.close(); }
});

test('throws InteractiveSignError with the API error code', async () => {
  const { server, base } = await startServer();
  try {
    const c = new InteractiveSignClient({ keyId: KEY, secret: SECRET, baseUrl: base });
    await assert.rejects(c.request('GET', '/missing'), (e) => e instanceof InteractiveSignError && e.status === 404 && e.code === 'not_found');
  } finally { server.close(); }
});

test('verifies a webhook and refuses tampering, old timestamps and mismatched ids', () => {
  const secret = 'whsec_example';
  const event = { id: 'd1', schemaVersion: '1.0', eventKind: 'envelope.completed', timestamp: new Date().toISOString(), data: {} };
  const raw = JSON.stringify(event);
  const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
  const headers = { 'x-is-webhook-signature': sig, 'x-is-webhook-delivery-id': 'd1', 'x-is-webhook-key-id': 'v1' };
  const ok = verifyWebhook(raw, headers, secret);
  assert.strictEqual(ok.valid, true);
  assert.strictEqual(ok.eventKind, 'envelope.completed');
  assert.strictEqual(verifyWebhook(raw + ' ', headers, secret).valid, false);
  assert.strictEqual(verifyWebhook(raw, { ...headers, 'x-is-webhook-delivery-id': 'd2' }, secret).valid, false);
  assert.strictEqual(verifyWebhook(raw, headers, secret, { now: new Date(Date.now() + 3600e3) }).reason, 'The timestamp is too old.');
});
