// Client-side checks: no secrets under public/, and auth.js refuses secret
// keys and unsafe ?next= redirects. auth.js runs in a sandbox with a fake
// window and a fake supabase-js, no browser or network needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import vm from 'node:vm';

const ROOT = new URL('..', import.meta.url).pathname;
const PUBLIC = join(ROOT, 'public');
const AUTH_JS = readFileSync(join(PUBLIC, 'js/auth.js'), 'utf8');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const fakeJwt = (payload) => `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.sig`;

function isServiceRoleJwt(token) {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).role === 'service_role';
  } catch {
    return false;
  }
}

test('no Supabase secret keys or service_role JWTs anywhere in public/', () => {
  const hits = [];
  for (const file of walk(PUBLIC)) {
    if (file.endsWith('vendor/supabase.js')) continue; // upstream library code, checked by hash
    const text = readFileSync(file, 'utf8');
    if (/sb_secret_[A-Za-z0-9_-]{8,}/.test(text)) hits.push(`${relative(ROOT, file)}: sb_secret_ key`);
    for (const jwt of text.match(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) ?? []) {
      if (isServiceRoleJwt(jwt)) hits.push(`${relative(ROOT, file)}: service_role JWT`);
    }
  }
  assert.deepEqual(hits, []);
});

function loadAuth({ url = 'https://test-ref.supabase.co', key = 'sb_publishable_abc', search = '', hash = '' } = {}) {
  const created = [];
  const window = {
    MORI_SUPABASE: { url, publishableKey: key },
    location: { origin: 'https://studio.example', search, hash, replace() {} },
    supabase: {
      createClient(u, k) {
        created.push({ u, k });
        return { auth: { onAuthStateChange() {} } };
      },
    },
  };
  const context = vm.createContext({ window, console: { error() {} }, URLSearchParams, atob, JSON });
  vm.runInContext(AUTH_JS, context);
  return { auth: window.MoriAuth, created };
}

test('auth.js starts with a publishable key', () => {
  const { auth, created } = loadAuth();
  assert.equal(auth.isConfigured(), true);
  assert.equal(created.length, 1);
});

test('auth.js refuses placeholders', () => {
  const { auth, created } = loadAuth({ url: 'https://YOUR-PROJECT-REF.supabase.co', key: 'sb_publishable_REPLACE_ME' });
  assert.equal(auth.isConfigured(), false);
  assert.equal(created.length, 0);
});

test('auth.js refuses an sb_secret_ key', () => {
  const { auth, created } = loadAuth({ key: 'sb_secret_abcdef123456' });
  assert.equal(auth.isConfigured(), false);
  assert.equal(created.length, 0);
});

test('auth.js refuses a legacy service_role JWT but accepts a legacy anon JWT', () => {
  assert.equal(loadAuth({ key: fakeJwt({ role: 'service_role' }) }).auth.isConfigured(), false);
  assert.equal(loadAuth({ key: fakeJwt({ role: 'anon' }) }).auth.isConfigured(), true);
});

test('?next= only allows our own pages', () => {
  const cases = {
    '?next=agents.html': 'agents.html',
    '?next=/index.html': 'index.html',
    '?next=https://evil.example/': 'agents.html',
    '?next=//evil.example': 'agents.html',
    '?next=javascript:alert(1)': 'agents.html',
    '': 'agents.html',
  };
  for (const [search, expected] of Object.entries(cases)) {
    assert.equal(loadAuth({ search }).auth.nextFromQuery(), expected, search);
  }
});

test('auth errors in the URL are surfaced (expired email link)', () => {
  const { auth } = loadAuth({ hash: '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid' });
  assert.equal(auth.urlAuthError().code, 'otp_expired');
  assert.equal(loadAuth().auth.urlAuthError(), null);
});

test('recovery links put the page in password-recovery mode', () => {
  const { auth } = loadAuth({ hash: '#access_token=a.b.c&type=recovery' });
  assert.equal(auth.isInRecovery(), true);
  assert.equal(loadAuth({ hash: '#access_token=a.b.c&type=signup' }).auth.isInRecovery(), false);
});
