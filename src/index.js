'use strict';
// Interactive Sign client for Node.js 18 and later. No dependencies.
// API contract: https://www.interactivesign.app/developers/api-contract/
// Webhook contract: https://www.interactivesign.app/developers/webhook-contract/

const crypto = require('crypto');

const DEFAULT_BASE_URL = 'https://account.interactivesign.app/api/v1';

/** An error answer from the API: {"error": {"code", "message"}} with the HTTP status. */
class InteractiveSignError extends Error {
  constructor(status, code, message, body) {
    super(message || code || ('HTTP ' + status));
    this.name = 'InteractiveSignError';
    this.status = status;
    this.code = code || 'http_' + status;
    this.body = body;
  }
}

/**
 * Signs a request as the API contract describes: lowercase hex HMAC-SHA256, keyed with the key's secret,
 * over the timestamp, the nonce, the method in capitals, the path and query exactly as sent, and the raw
 * body bytes, each joined by a line feed.
 */
function signRequest({ secret, timestamp, nonce, method, pathAndQuery, body }) {
  const head = Buffer.from(`${timestamp}\n${nonce}\n${method.toUpperCase()}\n${pathAndQuery}\n`, 'utf8');
  const bytes = body == null ? Buffer.alloc(0) : Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8');
  return crypto.createHmac('sha256', secret).update(Buffer.concat([head, bytes])).digest('hex');
}

class InteractiveSignClient {
  /**
   * @param {object} options
   * @param {string} options.keyId   The application's API Key Id (isk_test_... or isk_live_...).
   * @param {string} options.secret  The key's secret. Read it from your own secret store.
   * @param {string} [options.baseUrl] Defaults to https://account.interactivesign.app/api/v1
   * @param {Function} [options.fetch] A fetch implementation (defaults to the global fetch).
   */
  constructor({ keyId, secret, baseUrl = DEFAULT_BASE_URL, fetch: fetchImpl } = {}) {
    if (!keyId || !secret) throw new Error('keyId and secret are required: an application key from the portal, Developers, Applications.');
    this.keyId = keyId;
    this.secret = secret;
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.fetch = fetchImpl || globalThis.fetch;
    if (!this.fetch) throw new Error('No fetch is available. Use Node.js 18 or later, or pass options.fetch.');
  }

  /**
   * Sends one signed request and answers the parsed JSON (or a Buffer for a PDF).
   * @param {string} method GET, POST or DELETE.
   * @param {string} path A path under /api/v1, such as /envelopes.
   * @param {object} [opts] query (object), body (object, string or Buffer), contentType, idempotencyKey, signed (default true).
   */
  async request(method, path, { query, body, contentType, idempotencyKey, signed = true } = {}) {
    const url = new URL(this.baseUrl + path);
    if (query) for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    let raw = null;
    if (body !== undefined && body !== null) {
      raw = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8');
    }
    const headers = { Accept: 'application/json, application/pdf' };
    if (raw) headers['Content-Type'] = contentType || 'application/json; charset=utf-8';
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    if (signed) {
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const nonce = crypto.randomUUID();
      headers['X-IS-Key'] = this.keyId;
      headers['X-IS-Timestamp'] = timestamp;
      headers['X-IS-Nonce'] = nonce;
      headers['X-IS-Signature'] = signRequest({ secret: this.secret, timestamp, nonce, method, pathAndQuery: url.pathname + url.search, body: raw });
    }
    const res = await this.fetch(url, { method: method.toUpperCase(), headers, body: raw });
    const type = res.headers.get('content-type') || '';
    if (type.includes('application/pdf') && res.ok) return Buffer.from(await res.arrayBuffer());
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) {
      const err = data && data.error ? data.error : {};
      throw new InteractiveSignError(res.status, err.code, err.message, data);
    }
    return data;
  }

  // Account and health
  health() { return this.request('GET', '/health', { signed: false }); }
  getAccount() { return this.request('GET', '/account'); }

  // Envelopes
  createEnvelope(envelope, { idempotencyKey } = {}) { return this.request('POST', '/envelopes', { body: envelope, idempotencyKey }); }
  listEnvelopes(query) { return this.request('GET', '/envelopes', { query }); }
  getEnvelope(id) { return this.request('GET', `/envelopes/${enc(id)}`); }
  sendEnvelope(id) { return this.request('POST', `/envelopes/${enc(id)}/send`, { body: {} }); }
  voidEnvelope(id, reason) { return this.request('POST', `/envelopes/${enc(id)}/void`, { body: { reason } }); }
  remind(id) { return this.request('POST', `/envelopes/${enc(id)}/remind`, { body: {} }); }
  signingUrl(id, recipientId, productUserId) { return this.request('POST', `/envelopes/${enc(id)}/signing-url`, { body: { recipientId, productUserId } }); }
  recipientLink(id, recipientId) { return this.request('POST', `/envelopes/${enc(id)}/recipient-link`, { body: { recipientId } }); }
  auditTrail(id) { return this.request('GET', `/envelopes/${enc(id)}/audit`); }
  /** The final sealed PDF, once the envelope is Completed. Answers a Buffer. */
  downloadFinal(id) { return this.request('GET', `/envelopes/${enc(id)}/files/final`); }
  /** The certificate of completion alone. Answers a Buffer. */
  downloadCertificate(id) { return this.request('GET', `/envelopes/${enc(id)}/files/certificate`); }

  // Templates, documents and contacts
  listTemplates() { return this.request('GET', '/templates'); }
  getTemplate(id) { return this.request('GET', `/templates/${enc(id)}`); }
  listDocuments(query) { return this.request('GET', '/documents', { query }); }
  listContacts(query) { return this.request('GET', '/contacts', { query }); }
  addContact(contact) { return this.request('POST', '/contacts', { body: contact }); }

  // Bulk sends
  createBulkSend(bulkSend, { idempotencyKey } = {}) { return this.request('POST', '/bulk-sends', { body: bulkSend, idempotencyKey }); }
  getBulkSend(id) { return this.request('GET', `/bulk-sends/${enc(id)}`); }

  // Webhook endpoints
  createWebhookEndpoint(url, eventKinds) { return this.request('POST', '/webhook-endpoints', { body: { url, eventKinds } }); }
  listWebhookEndpoints() { return this.request('GET', '/webhook-endpoints'); }
  deleteWebhookEndpoint(id) { return this.request('DELETE', `/webhook-endpoints/${enc(id)}`); }

  /** Public: checks a signed PDF (Buffer) or its SHA-256 (hex string) against completed envelopes. */
  verify(pdfOrSha256) {
    return Buffer.isBuffer(pdfOrSha256)
      ? this.request('POST', '/verify', { body: pdfOrSha256, contentType: 'application/pdf', signed: false })
      : this.request('POST', '/verify', { body: { sha256: pdfOrSha256 }, signed: false });
  }
}

function enc(id) { return encodeURIComponent(String(id)); }

function header(headers, name) {
  if (!headers) return undefined;
  if (typeof headers.get === 'function') return headers.get(name) || undefined;
  const want = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) if (k.toLowerCase() === want) return Array.isArray(v) ? v[0] : v;
  return undefined;
}

/**
 * Checks an Interactive Sign webhook as the webhook contract describes: the HMAC-SHA256 signature over the
 * exact body bytes, the timestamp window, and that the delivery id header matches the body.
 * Replay protection (not processing the same delivery id twice) is yours: keep accepted ids for the window.
 *
 * @param {Buffer|string} rawBody The raw request body, read before any parsing.
 * @param {object} headers The request headers (a plain object or a Headers instance).
 * @param {string} secret The secret named by X-IS-Webhook-Key-Id.
 * @param {object} [opts] maxAgeSeconds (default 600), now (a Date, for tests).
 * @returns {{valid: boolean, reason?: string, deliveryId?: string, eventKind?: string, event?: object}}
 */
function verifyWebhook(rawBody, headers, secret, { maxAgeSeconds = 600, now = new Date() } = {}) {
  if (rawBody == null || !secret) return { valid: false, reason: 'The body or the secret is missing.' };
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');
  const sig = header(headers, 'X-IS-Webhook-Signature');
  if (!sig || !sig.startsWith('sha256=')) return { valid: false, reason: 'The X-IS-Webhook-Signature header is missing or malformed.' };
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(body).digest('hex'), 'utf8');
  const given = Buffer.from(sig.slice(7).trim().toLowerCase(), 'utf8');
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return { valid: false, reason: 'The signature does not match.' };
  let event;
  try { event = JSON.parse(body.toString('utf8')); } catch { return { valid: false, reason: 'The body is not JSON.' }; }
  const ts = Date.parse(event.timestamp);
  if (Number.isNaN(ts)) return { valid: false, reason: 'The timestamp could not be read.' };
  const age = (now.getTime() - ts) / 1000;
  if (age > maxAgeSeconds) return { valid: false, reason: 'The timestamp is too old.' };
  if (age < -30) return { valid: false, reason: 'The timestamp is in the future.' };
  if (header(headers, 'X-IS-Webhook-Delivery-Id') !== event.id) return { valid: false, reason: 'The delivery id header does not match the body.' };
  return { valid: true, deliveryId: event.id, eventKind: event.eventKind, event };
}

module.exports = { InteractiveSignClient, InteractiveSignError, verifyWebhook, signRequest, DEFAULT_BASE_URL };
