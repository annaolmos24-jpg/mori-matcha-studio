// Mori Matcha Social Studio: browser auth helpers (Supabase Auth).
//
// Load order on every page that needs auth:
//   <script src="/js/vendor/supabase.js"></script>   official supabase-js UMD build
//   <script src="/js/supabase-config.js"></script>   public URL + publishable key
//   <script src="/js/auth.js"></script>              this file -> window.MoriAuth
//
// IMPORTANT: page gating here is UX only. Anyone can edit browser code.
// The real checks are row level security in Supabase and
// netlify/functions/_lib/require-super-admin.mjs on every /api call.
//
// This is a client-only app, so supabase-js uses its default implicit flow:
// after email confirmation, password reset or Google sign-in, Supabase sends
// the user back with tokens in the URL fragment and the client stores the
// session in localStorage. No server callback route is needed.
(function () {
  'use strict';

  // Pages we may send people back to after sign-in. Anything else goes to
  // the default, so a crafted ?next= link cannot bounce users off-site.
  var SAFE_NEXT = ['agents.html', 'index.html', 'calendar.html', 'how-it-works.html'];
  var DEFAULT_NEXT = 'agents.html';

  // Capture this before supabase-js reads and clears the URL fragment.
  var openedFromRecoveryLink = /(^|[#&])type=recovery(&|$)/.test(window.location.hash);

  // True for keys that must never be in a browser: new secret keys
  // (sb_secret_...) and legacy JWT keys whose role claim is service_role.
  function looksSecret(key) {
    if (/^sb_secret_/.test(key)) return true;
    var parts = key.split('.');
    if (parts.length !== 3) return false;
    try {
      var payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      return payload && payload.role === 'service_role';
    } catch (e) {
      return false;
    }
  }

  // H1: auth errors Supabase sends back in the URL, for example an expired
  // confirmation or reset link (#error_code=otp_expired). Read before the
  // client touches the URL.
  var urlAuthError = (function () {
    var params = new URLSearchParams(window.location.hash.replace(/^#/, '') + '&' + window.location.search.replace(/^\?/, ''));
    var code = params.get('error_code') || params.get('error');
    return code ? { code: code } : null;
  })();

  var cfg = window.MORI_SUPABASE || {};
  var configured =
    typeof cfg.url === 'string' &&
    /^https:\/\/[^/]+$/.test(cfg.url) &&
    cfg.url.indexOf('YOUR-PROJECT-REF') === -1 &&
    typeof cfg.publishableKey === 'string' &&
    cfg.publishableKey.indexOf('REPLACE_ME') === -1;

  if (configured && looksSecret(cfg.publishableKey)) {
    // Refuse to run with a secret key in the browser.
    configured = false;
    console.error('supabase-config.js holds a secret key. Use the publishable key only.');
  }

  var client = null;
  if (configured && window.supabase && typeof window.supabase.createClient === 'function') {
    client = window.supabase.createClient(cfg.url, cfg.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }

  var recoveryListeners = [];
  var inRecovery = false;
  function enterRecovery() {
    if (inRecovery) return;
    inRecovery = true;
    recoveryListeners.forEach(function (fn) { fn(); });
  }

  if (client) {
    // Registered right after createClient so the PASSWORD_RECOVERY event that
    // fires while the client reads the reset link is not missed.
    client.auth.onAuthStateChange(function (event) {
      if (event === 'PASSWORD_RECOVERY') enterRecovery();
    });
    if (openedFromRecoveryLink) enterRecovery();
  }

  function notConfigured() {
    return { data: null, error: { message: 'Sign-in is not set up yet. See docs/supabase-auth-setup.md.' } };
  }

  function pageUrl(page) {
    return window.location.origin + '/' + page;
  }

  function safeNext(value) {
    var v = String(value || '').replace(/^\/+/, '');
    return SAFE_NEXT.indexOf(v) !== -1 ? v : DEFAULT_NEXT;
  }

  function nextFromQuery() {
    return safeNext(new URLSearchParams(window.location.search).get('next'));
  }

  // ---- Sign up / sign in / sign out ---------------------------------------

  function signUpWithEmail(email, password) {
    if (!client) return Promise.resolve(notConfigured());
    return client.auth.signUp({
      email: email,
      password: password,
      // Must be on the Redirect URLs allowlist in Supabase.
      options: { emailRedirectTo: pageUrl('login.html?next=' + nextFromQuery()) },
    });
  }

  function signInWithEmail(email, password) {
    if (!client) return Promise.resolve(notConfigured());
    return client.auth.signInWithPassword({ email: email, password: password });
  }

  function signInWithGoogle(nextPage) {
    if (!client) return Promise.resolve(notConfigured());
    // Redirects the browser to Google, then back here with the session.
    return client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: pageUrl(safeNext(nextPage || nextFromQuery())) },
    });
  }

  function signOut() {
    if (!client) return Promise.resolve({ error: null });
    return client.auth.signOut();
  }

  // ---- Passwords -----------------------------------------------------------

  // Supabase does not reveal whether an account exists for this email.
  function sendPasswordReset(email) {
    if (!client) return Promise.resolve(notConfigured());
    return client.auth.resetPasswordForEmail(email, { redirectTo: pageUrl('login.html') });
  }

  // Works once the reset link has signed the user in (PASSWORD_RECOVERY).
  function updatePassword(newPassword) {
    if (!client) return Promise.resolve(notConfigured());
    return client.auth.updateUser({ password: newPassword });
  }

  function onPasswordRecovery(fn) {
    recoveryListeners.push(fn);
    if (inRecovery) fn();
  }

  // ---- Session and role ----------------------------------------------------

  function getSession() {
    if (!client) return Promise.resolve(null);
    return client.auth.getSession().then(function (res) {
      return (res.data && res.data.session) || null;
    });
  }

  // Asks Supabase Auth to confirm the user (not just the local copy).
  function getUser() {
    if (!client) return Promise.resolve(null);
    return client.auth.getUser().then(function (res) {
      return (res.data && res.data.user) || null;
    }, function () { return null; });
  }

  // RLS only lets a user read their own row, so this returns their own role.
  // Resolves to the role, or null when there is no profile row.
  // Rejects when the lookup itself fails, so callers can show an error.
  function getRole(userId) {
    if (!client || !userId) return Promise.resolve(null);
    return client
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle()
      .then(function (res) {
        if (res.error) throw new Error('role lookup failed');
        return res.data ? res.data.role : null;
      });
  }

  // Page gate. Resolves to one of:
  //   { status: 'not-configured' }
  //   { status: 'signed-out' }            (and redirects to login.html)
  //   { status: 'no-access', user, role } (signed in, not super_admin)
  //   { status: 'ok', user, role }        (super_admin)
  //   { status: 'error', user }           (could not read the role; fails closed)
  // UX only. The page must still not call /api unless status is 'ok', and the
  // server re-checks every call.
  // opts.redirect === false: report 'signed-out' instead of going to login
  // (the Agents page shows a guest demo then).
  function requireSuperAdmin(thisPage, opts) {
    if (!client) return Promise.resolve({ status: 'not-configured' });
    return getUser().then(function (user) {
      if (!user) {
        if (!(opts && opts.redirect === false)) {
          window.location.replace('login.html?next=' + encodeURIComponent(safeNext(thisPage)));
        }
        return { status: 'signed-out' };
      }
      return getRole(user.id).then(function (role) {
        return { status: role === 'super_admin' ? 'ok' : 'no-access', user: user, role: role };
      }, function () {
        return { status: 'error', user: user };
      });
    });
  }

  // Bearer header for /api calls (agent chat, Approve).
  function authHeader() {
    return getSession().then(function (s) {
      return s ? { Authorization: 'Bearer ' + s.access_token } : {};
    });
  }

  window.MoriAuth = {
    isConfigured: function () { return !!client; },
    signUpWithEmail: signUpWithEmail,
    signInWithEmail: signInWithEmail,
    signInWithGoogle: signInWithGoogle,
    signOut: signOut,
    sendPasswordReset: sendPasswordReset,
    updatePassword: updatePassword,
    onPasswordRecovery: onPasswordRecovery,
    isInRecovery: function () { return inRecovery; },
    urlAuthError: function () { return urlAuthError; },
    getSession: getSession,
    getUser: getUser,
    getRole: getRole,
    requireSuperAdmin: requireSuperAdmin,
    authHeader: authHeader,
    nextFromQuery: nextFromQuery,
  };
})();
