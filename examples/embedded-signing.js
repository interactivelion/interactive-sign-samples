'use strict';
// Embedded signing: create an envelope with delivery "embedded", then get a short lived, single use signing
// URL for the signer and open it in your own page with the embed script.
//
//   IS_KEY_ID=isk_test_... IS_KEY_SECRET=... node examples/embedded-signing.js
//
// In your page (the page's domain must be listed for the application; test envelopes skip that check):
//   load https://account.interactivesign.app/embed/interactive-sign.js and open the URL printed below.
//   The embed guide: https://www.interactivesign.app/developers/embed-guide/
const { InteractiveSignClient } = require('../src');

async function main() {
  const client = new InteractiveSignClient({ keyId: process.env.IS_KEY_ID, secret: process.env.IS_KEY_SECRET, baseUrl: process.env.IS_BASE_URL });
  const envelope = await client.createEnvelope({
    subject: 'Embedded signing sample',
    delivery: 'embedded',
    testMode: true,
    documents: [{ name: 'Consent', html: '<h1>Consent</h1><p>I consent.</p><p>[sig|req|signer1]</p>' }],
    recipients: [{ name: 'Test Signer', email: 'signer@example.com', role: 'signer' }],
  });
  const id = envelope.id;
  const recipient = envelope.recipients[0];
  const link = await client.signingUrl(id, recipient.id, 'user-123');
  console.log('Envelope', id);
  console.log('Signing URL (single use, short lived):', link.signingUrl, 'expires', link.expiresAt);
}

main().catch((e) => { console.error(e.code || e.name, e.message); process.exit(1); });
