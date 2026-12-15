'use strict';
// A minimal webhook receiver with Node's own http module.
//
//   IS_WEBHOOK_SECRET=... node examples/webhook-receiver.js
//
// Register its public https address with POST /webhook-endpoints (the answer shows the signing secret once),
// or pass it as callbackUrl when you create an envelope. Answer 2xx within 15 seconds; anything else is retried.
const http = require('http');
const { verifyWebhook } = require('../src');

const secret = process.env.IS_WEBHOOK_SECRET;
const seen = new Map(); // delivery id -> time; keep for the ten minute window (use a table in production)

http.createServer((req, res) => {
  if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const result = verifyWebhook(Buffer.concat(chunks), req.headers, secret);
    if (!result.valid) { console.warn('Refused:', result.reason); res.writeHead(400); return res.end(); }
    if (seen.has(result.deliveryId)) { res.writeHead(200); return res.end(); } // a repeat; already handled
    seen.set(result.deliveryId, Date.now());

    const { eventKind, event } = result;
    console.log(eventKind, event.data.envelopeId, event.data.status, event.data.externalReference || '');
    if (eventKind === 'file.ready') {
      // Download the sealed PDF: client.downloadFinal(event.data.envelopeId)
    }
    res.writeHead(200);
    res.end();
  });
}).listen(process.env.PORT || 3000, () => console.log('Listening on', process.env.PORT || 3000));
