'use strict';
// Send a test envelope by email, then read it back.
//
//   IS_KEY_ID=isk_test_... IS_KEY_SECRET=... SIGNER_EMAIL=you@example.com node examples/send-envelope.js
//
// A test key (isk_test_) makes a free, watermarked test envelope that is never legally binding and never
// counts toward a plan. The document is HTML with Dropbox Sign style text tags, so no PDF is needed.
const { InteractiveSignClient } = require('../src');

async function main() {
  const client = new InteractiveSignClient({
    keyId: process.env.IS_KEY_ID,
    secret: process.env.IS_KEY_SECRET,
    baseUrl: process.env.IS_BASE_URL, // optional; defaults to production
  });

  const envelope = await client.createEnvelope({
    subject: 'Please sign the sample agreement',
    message: 'This is a test envelope from the Interactive Sign samples.',
    delivery: 'email',
    testMode: true,
    externalReference: 'sample-' + Date.now(),
    documents: [{
      name: 'Sample Agreement',
      html: '<h1>Sample Agreement</h1><p>I agree to the sample terms.</p>'
          + '<p>Signature: [sig|req|signer1]</p><p>Date: [date|req|signer1]</p>',
    }],
    recipients: [{ name: process.env.SIGNER_NAME || 'Test Signer', email: process.env.SIGNER_EMAIL, role: 'signer' }],
  }, { idempotencyKey: 'sample-' + Date.now() });

  const id = envelope.id;
  console.log('Created envelope', id, 'status', envelope.status);

  const current = await client.getEnvelope(id);
  for (const r of current.recipients || []) console.log('Recipient', r.name, r.email, r.status);
}

main().catch((e) => { console.error(e.code || e.name, e.message); process.exit(1); });
