// Unit tests for the server-side super_admin gate. No network: Supabase is mocked.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { requireSuperAdmin, getBearerToken } from '../netlify/functions/_lib/require-super-admin.mjs';
import agentChat from '../netlify/functions/agent-chat.mjs';
import approve from '../netlify/functions/approve.mjs';

const ENV = { SUPABASE_URL: 'https://example-ref.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' };
const USER = { id: '00000000-0000-4000-8000-000000000001', email: 'someone@example.com' };

function request(token, method = 'POST') {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  return new Request('http://localhost/api/agent-chat', { method, headers });
}

/**
 * Fake createClient. users: token -> user. roles: user id -> role.
 * Records what it was called with so tests can check RLS wiring.
 */
function fakeSupabase({ users = {}, roles = {}, getUserThrows = false, profileError = null } = {}) {
  const calls = { createClient: [], getUser: [], profileQuery: [] };
  const createClient = (url, key, options) => {
    calls.createClient.push({ url, key, options });
    return {
      auth: {
        async getUser(token) {
          calls.getUser.push(token);
          if (getUserThrows) throw new Error('network');
          const user = users[token];
          return user
            ? { data: { user }, error: null }
            : { data: { user: null }, error: { message: 'invalid JWT', status: 401 } };
        },
      },
      from(table) {
        const q = { table, filters: [] };
        calls.profileQuery.push(q);
        return {
          select(cols) {
            q.cols = cols;
            return this;
          },
          eq(col, val) {
            q.filters.push([col, val]);
            return this;
          },
          async maybeSingle() {
            if (profileError) return { data: null, error: profileError };
            const id = q.filters.find(([c]) => c === 'id')?.[1];
            return { data: id in roles ? { role: roles[id] } : null, error: null };
          },
        };
      },
    };
  };
  return { createClient, calls };
}

test('no Authorization header -> 401, Supabase never called', async () => {
  const fake = fakeSupabase();
  const r = await requireSuperAdmin(request(null), { createClient: fake.createClient, env: ENV });
  assert.equal(r.ok, false);
  assert.equal(r.response.status, 401);
  assert.equal(r.response.headers.get('Cache-Control'), 'no-store');
  assert.equal(fake.calls.createClient.length, 0);
});

test('malformed Authorization header -> 401', async () => {
  const req = new Request('http://localhost/x', { method: 'POST', headers: { Authorization: 'Basic abc' } });
  const r = await requireSuperAdmin(req, { createClient: fakeSupabase().createClient, env: ENV });
  assert.equal(r.response.status, 401);
  assert.equal(getBearerToken(new Request('http://x', { headers: { Authorization: 'Bearer ' } })), null);
});

test('invalid token -> 401', async () => {
  const fake = fakeSupabase();
  const r = await requireSuperAdmin(request('bad.token.here'), { createClient: fake.createClient, env: ENV });
  assert.equal(r.ok, false);
  assert.equal(r.response.status, 401);
  assert.deepEqual(fake.calls.getUser, ['bad.token.here']);
  assert.equal(fake.calls.profileQuery.length, 0, 'role is not read for an invalid token');
});

test('getUser throwing (network error) -> 401, fails closed', async () => {
  const fake = fakeSupabase({ getUserThrows: true });
  const r = await requireSuperAdmin(request('tok'), { createClient: fake.createClient, env: ENV });
  assert.equal(r.response.status, 401);
});

test('role user -> 403', async () => {
  const fake = fakeSupabase({ users: { tok: USER }, roles: { [USER.id]: 'user' } });
  const r = await requireSuperAdmin(request('tok'), { createClient: fake.createClient, env: ENV });
  assert.equal(r.ok, false);
  assert.equal(r.response.status, 403);
  const body = await r.response.json();
  assert.deepEqual(body, { error: 'Not allowed' });
});

test('missing profile row -> 403', async () => {
  const fake = fakeSupabase({ users: { tok: USER }, roles: {} });
  const r = await requireSuperAdmin(request('tok'), { createClient: fake.createClient, env: ENV });
  assert.equal(r.response.status, 403);
});

test('profile query error -> 500, fails closed', async () => {
  const fake = fakeSupabase({ users: { tok: USER }, profileError: { message: 'boom' } });
  const r = await requireSuperAdmin(request('tok'), { createClient: fake.createClient, env: ENV });
  assert.equal(r.ok, false);
  assert.equal(r.response.status, 500);
});

test('super_admin -> allowed, role read under RLS with the caller token', async () => {
  const fake = fakeSupabase({ users: { tok: USER }, roles: { [USER.id]: 'super_admin' } });
  const r = await requireSuperAdmin(request('tok'), { createClient: fake.createClient, env: ENV });
  assert.equal(r.ok, true);
  assert.equal(r.user.id, USER.id);

  const [{ url, key, options }] = fake.calls.createClient;
  assert.equal(url, ENV.SUPABASE_URL);
  assert.equal(key, ENV.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(options.global.headers.Authorization, 'Bearer tok');
  assert.equal(options.auth.persistSession, false);

  const [q] = fake.calls.profileQuery;
  assert.equal(q.table, 'profiles');
  assert.deepEqual(q.filters, [['id', USER.id]]);
});

test('missing env -> 500, never allowed', async () => {
  const fake = fakeSupabase({ users: { tok: USER }, roles: { [USER.id]: 'super_admin' } });
  const r = await requireSuperAdmin(request('tok'), { createClient: fake.createClient, env: {} });
  assert.equal(r.ok, false);
  assert.equal(r.response.status, 500);
});

for (const [name, handler] of [['agent-chat', agentChat], ['approve', approve]]) {
  test(`${name}: GET -> 405`, async () => {
    const res = await handler(request(null, 'GET'));
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('Allow'), 'POST');
  });

  test(`${name}: POST without token -> 401 and no-store`, async () => {
    const res = await handler(request(null));
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('Cache-Control'), 'no-store');
  });
}

test('oversized Authorization header -> 401 before any network call', async () => {
  const fake = fakeSupabase();
  const r = await requireSuperAdmin(request('a'.repeat(9000)), { createClient: fake.createClient, env: ENV });
  assert.equal(r.response.status, 401);
  assert.equal(fake.calls.createClient.length, 0);
});
