/// <reference types="node" />

export declare const DEFAULT_BASE_URL: string;

export declare class InteractiveSignError extends Error {
  status: number;
  code: string;
  body: unknown;
}

export interface ClientOptions {
  /** The application's API Key Id, isk_test_... or isk_live_... */
  keyId: string;
  /** The key's secret. Read it from your own secret store. */
  secret: string;
  /** Defaults to https://account.interactivesign.app/api/v1 */
  baseUrl?: string;
  fetch?: typeof fetch;
}

export interface RequestOptions {
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: object | string | Buffer;
  contentType?: string;
  idempotencyKey?: string;
  signed?: boolean;
}

export declare class InteractiveSignClient {
  constructor(options: ClientOptions);
  request<T = any>(method: 'GET' | 'POST' | 'DELETE', path: string, options?: RequestOptions): Promise<T>;
  health(): Promise<any>;
  getAccount(): Promise<any>;
  createEnvelope(envelope: object, options?: { idempotencyKey?: string }): Promise<any>;
  listEnvelopes(query?: { status?: string; externalReference?: string; from?: string; to?: string; top?: number }): Promise<any>;
  getEnvelope(id: string): Promise<any>;
  sendEnvelope(id: string): Promise<any>;
  voidEnvelope(id: string, reason: string): Promise<any>;
  remind(id: string): Promise<any>;
  signingUrl(id: string, recipientId: string, productUserId?: string): Promise<any>;
  recipientLink(id: string, recipientId: string): Promise<any>;
  auditTrail(id: string): Promise<any>;
  downloadFinal(id: string): Promise<Buffer>;
  downloadCertificate(id: string): Promise<Buffer>;
  listTemplates(): Promise<any>;
  getTemplate(id: string): Promise<any>;
  listDocuments(query?: { documentTypeId?: string; search?: string }): Promise<any>;
  listContacts(query?: { search?: string; top?: number }): Promise<any>;
  addContact(contact: { name: string; email: string; phone?: string; company?: string; notes?: string }): Promise<any>;
  createBulkSend(bulkSend: object, options?: { idempotencyKey?: string }): Promise<any>;
  getBulkSend(id: string): Promise<any>;
  createWebhookEndpoint(url: string, eventKinds?: string[]): Promise<any>;
  listWebhookEndpoints(): Promise<any>;
  deleteWebhookEndpoint(id: string): Promise<any>;
  verify(pdfOrSha256: Buffer | string): Promise<any>;
}

export interface WebhookResult {
  valid: boolean;
  reason?: string;
  deliveryId?: string;
  eventKind?: string;
  event?: any;
}

export declare function verifyWebhook(
  rawBody: Buffer | string,
  headers: Record<string, string | string[] | undefined> | Headers,
  secret: string,
  options?: { maxAgeSeconds?: number; now?: Date }
): WebhookResult;

export declare function signRequest(args: {
  secret: string; timestamp: string; nonce: string; method: string; pathAndQuery: string; body?: Buffer | string | null;
}): string;
