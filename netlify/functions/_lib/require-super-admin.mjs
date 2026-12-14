// Server-side gate for every sensitive Netlify Function (agent chat, Approve).
// This is the real access check. Page gating in public/js/auth.js is UX only.
//
// How it works
//   1. Read "Authorization: Bearer <Supabase access token>" from the request.
//   2. Ask Supabase Auth who that token belongs to (auth.getUser(token)).
//      This is a network call to Supabase, so expired, revoked or forged
//      tokens fail here.
//   3. Read the caller's role from public.profiles with a client that sends
//      the caller's own token, so row level security applies. No secret key
//      is needed or used.
//   4. 401 if there is no valid token, 403 if the role is not super_admin.
//
// Env (Netlify UI > Site configuration > Environment variables):
//   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY  (both public values)
//
// Files in netlify/functions/_lib/ are helpers, not deployed functions
// (a folder is only a function when it has <folder>.mjs or index.mjs).

import { createClient as supabaseCreateClient } from '@supabase/supabase-js';

const NO_STORE = { 'Cache-Control': 'no-store' };
// Supabase access tokens are well under this. Longer headers are rejected
// before any network call.
const MAX_HEADER_LENGTH = 8192;

/** JSON Response that is never cached. */
export function json(status, body, extraHeaders = {}) {
  return Response.json(body, { status, headers: { ...NO_STORE, ...extraHeaders } });
}

/** Returns the bearer token, or null. */
export function getBearerToken(req) {
  const header = req.headers.get('authorization');
  if (!header) return null;
  if (header.length > MAX_HEADER_LENGTH) return null;
  const match = /^Bearer\s+([A-Za-z0-9._~+/-]+=*)$/i.exec(header.trim());
  return match ? match[1] : null;
}

const unauthorized = () =>
  json(401, { error: 'Sign in required' }, { 'WWW-Authenticate': 'Bearer' });
const forbidden = () => json(403, { error: 'Not allowed' });
const serverError = () => json(500, { error: 'Access check failed' });

/**
 * @param {Request} req
 * @param {object} [deps] injectable for tests
 * @param {Function} [deps.createClient] defaults to supabase-js createClient
 * @param {object} [deps.env] defaults to process.env
 * @returns {Promise<{ok: true, user: object} | {ok: false, response: Response}>}
 */
export async function requireSuperAdmin(req, deps = {}) {
  const createClient = deps.createClient ?? supabaseCreateClient;
  const env = deps.env ?? process.env;

  const token = getBearerToken(req);
  if (!token) return { ok: false, response: unauthorized() };

  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    console.error('require-super-admin: SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY is not set');
    return { ok: false, response: serverError() };
  }

  // One short-lived client per request, carrying the caller's token so that
  // database reads run as that user under RLS. Never persist a session here.
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  let user;
  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user?.id) return { ok: false, response: unauthorized() };
    user = data.user;
  } catch {
    return { ok: false, response: unauthorized() };
  }

  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();
    if (error) {
      console.error('require-super-admin: profile lookup failed');
      return { ok: false, response: serverError() };
    }
    if (data?.role !== 'super_admin') return { ok: false, response: forbidden() };
  } catch {
    console.error('require-super-admin: profile lookup threw');
    return { ok: false, response: serverError() };
  }

  return { ok: true, user };
}
