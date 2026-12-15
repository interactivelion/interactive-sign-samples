# Interactive Sign API Samples

Samples and a small Node.js client for the [Interactive Sign](https://www.interactivesign.app/) electronic signature API.
Send documents for signature from your own product, open signing inside your own page, and hear back by webhook.

- Developer documentation: https://www.interactivesign.app/developers/
- API contract (every route): https://www.interactivesign.app/developers/api-contract/
- Webhook contract: https://www.interactivesign.app/developers/webhook-contract/
- Embed guide: https://www.interactivesign.app/developers/embed-guide/

## What Is Here

- `src/`: the `interactive-sign` Node.js client (Node 18 or later, no dependencies). It signs every request and checks webhooks.
- `examples/send-envelope.js`: send a test envelope by email and read it back.
- `examples/embedded-signing.js`: create an embedded envelope and get a single use signing URL for your page.
- `examples/webhook-receiver.js`: receive webhooks and check their signatures.
- `postman/interactive-sign.postman_collection.json`: every API route as a Postman collection that signs each request for you.
- `openapi/openapi.json`: an OpenAPI 3.0 description of the API.

## Get a Key

1. Sign up at https://account.interactivesign.app/portal/signup.aspx and verify your email address.
2. In the portal, under Developers, Applications, create an application and a test key. The secret is shown once, so keep it in your own secret store.
3. Test keys start with `isk_test_`. Test envelopes are free, carry a watermark, are never legally binding and never count toward a plan. Create a live key (`isk_live_`) when you are ready.

## Install

```sh
npm install github:interactivelion/interactive-sign-samples
```

## Send a Test Envelope

```js
const { InteractiveSignClient } = require('interactive-sign');

const client = new InteractiveSignClient({
  keyId: process.env.IS_KEY_ID,       // isk_test_...
  secret: process.env.IS_KEY_SECRET,
});

const envelope = await client.createEnvelope({
  subject: 'Please sign the sample agreement',
  delivery: 'email',
  testMode: true,
  documents: [{
    name: 'Sample Agreement',
    html: '<h1>Sample Agreement</h1><p>Signature: [sig|req|signer1]</p><p>Date: [date|req|signer1]</p>',
  }],
  recipients: [{ name: 'Test Signer', email: 'signer@example.com', role: 'signer' }],
});
console.log(envelope.id, envelope.status);
```

Documents can be PDFs (`contentBase64`) or HTML (`html`). Fields come from Dropbox Sign style text tags such as
`[sig|req|signer1]`, so documents moving from Dropbox Sign keep working, or from a list of coordinates.

Run the examples with your own key:

```sh
IS_KEY_ID=isk_test_... IS_KEY_SECRET=... SIGNER_EMAIL=you@example.com node examples/send-envelope.js
IS_KEY_ID=isk_test_... IS_KEY_SECRET=... node examples/embedded-signing.js
IS_WEBHOOK_SECRET=... node examples/webhook-receiver.js
```

## How Requests Are Signed

Every route except `GET /health` and `POST /verify` carries four headers:

- `X-IS-Key`: the key id.
- `X-IS-Timestamp`: Unix time in seconds, within 300 seconds of the server's clock.
- `X-IS-Nonce`: a random value, never reused with the same key.
- `X-IS-Signature`: lowercase hex HMAC-SHA256, keyed with the key's secret, over the timestamp, the nonce, the method in
  capitals, the path and query exactly as sent (for example `/api/v1/envelopes?status=Sent`), and the raw body bytes,
  each joined by a line feed.

The client does this for you (`signRequest` is exported if you want to see it). In Postman, the collection's
pre-request script does it: set the `apiKeyId` and `apiKeySecret` variables, ideally in a Postman environment or vault
rather than in the collection itself.

## Webhooks

```js
const { verifyWebhook } = require('interactive-sign');
const result = verifyWebhook(rawBodyBuffer, req.headers, process.env.IS_WEBHOOK_SECRET);
if (!result.valid) return res.status(400).end();
console.log(result.eventKind, result.event.data.envelopeId);
```

Read the raw body before parsing it, answer 2xx within 15 seconds, and ignore a delivery id you have already handled.

## Tests

```sh
npm test
```

The tests run offline against a local server.

## Support

support@interactivesign.app

## License

MIT
