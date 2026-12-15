// Shared fakes for function tests. No network: Supabase, Anthropic and GitHub are mocked.
export const ENV_SUPA = { SUPABASE_URL: 'https://example-ref.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' };
export const ADMIN = { id: '00000000-0000-4000-8000-0000000000aa', email: 'admin@example.com' };
export const USER = { id: '00000000-0000-4000-8000-0000000000bb', email: 'user@example.com' };
export const FAKE_ANTHROPIC_KEY = 'sk-ant-test-DO-NOT-LEAK-1234567890';
export const FAKE_GITHUB_TOKEN = 'github_pat_TEST_DO_NOT_LEAK_1234567890abcdef';

/** deps.guard for requireSuperAdmin: tokens "admin" and "user". */
export function guard() {
  const users = { admin: ADMIN, user: USER };
  const roles = { [ADMIN.id]: 'super_admin', [USER.id]: 'user' };
  return {
    env: ENV_SUPA,
    createClient: () => {
      let id;
      return {
        auth: {
          async getUser(t) {
            return users[t] ? { data: { user: users[t] }, error: null } : { data: { user: null }, error: { message: 'bad' } };
          },
        },
        from() {
          return {
            select() { return this; },
            eq(_c, v) { id = v; return this; },
            async maybeSingle() { return { data: roles[id] ? { role: roles[id] } : null, error: null }; },
          };
        },
      };
    },
  };
}

export function req(path, { token, method = 'POST', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Request(`http://localhost${path}`, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
}

/** Records every call; route(url, init) returns { status, body } or throws. */
export function fakeFetch(route) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const r = await route(String(url), init);
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  };
  fn.calls = calls;
  return fn;
}

export function claudeReply(obj, extra = {}) {
  return { status: 200, body: { id: 'msg_1', type: 'message', role: 'assistant', content: [{ type: 'text', text: JSON.stringify(obj) }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 10 }, ...extra } };
}
