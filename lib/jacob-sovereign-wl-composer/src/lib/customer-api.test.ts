import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createCustomerApi } from './customer-api';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

const api = () => createCustomerApi({
  userId: 'verified-account',
  currentUserId: () => 'verified-account',
  getToken: async () => 'test-session',
});

describe('customer service failures', () => {
  for (const status of [500, 502, 503, 504]) {
    it(`does not present HTTP ${status} as a credential rejection`, async () => {
      globalThis.fetch = async () => new Response(JSON.stringify({ error: 'internal_server_error' }), { status });
      await assert.rejects(api().me(), (error: any) =>
        error.status === status && /account has not been rejected/.test(error.message));
    });
  }
  it('preserves authentication denials', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({ error: 'authentication_required' }), { status: 401 });
    await assert.rejects(api().me(), { status: 401, message: 'authentication required' });
  });
  it('uses workspace copy without changing the server error status', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({ error: 'customer_slug_already_registered' }), { status: 409 });
    await assert.rejects(api().me(), { status: 409, message: 'workspace slug already registered' });
  });
});
