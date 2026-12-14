// agents.html: super_admin gate (UX only; the /api functions enforce access).
// Rule: no /api calls unless the gate says status === 'ok'.
(function () {
  'use strict';

  var auth = window.MoriAuth;
  var $ = function (id) { return document.getElementById(id); };
  var status = $('status');

  function setStatus(text, isError) {
    status.textContent = text;
    status.classList.toggle('is-error', !!isError);
  }

  Array.prototype.forEach.call(document.querySelectorAll('.js-signout'), function (btn) {
    btn.addEventListener('click', function () {
      btn.disabled = true;
      auth.signOut().then(function () { window.location.replace('login.html'); });
    });
  });

  if (!auth) {
    setStatus("Sign-in didn't load. Refresh to try again.", true);
    return;
  }

  auth.requireSuperAdmin('agents.html').then(function (gate) {
    if (gate.status === 'not-configured') {
      setStatus("Sign-in isn't set up yet. See docs/supabase-auth-setup.md.", true);
      return;
    }
    if (gate.status === 'signed-out') {
      setStatus('Taking you to sign in...');
      return;
    }
    if (gate.status === 'error') {
      setStatus("We couldn't check your access. Refresh to try again.", true);
      return;
    }
    if (gate.status !== 'ok') {
      $('no-access-email').textContent = gate.user.email || '';
      setStatus('');
      $('no-access').hidden = false;
      $('no-access-title').focus();
      return;
    }

    // super_admin: show the console. Agent chat calls will be added here,
    // and must send MoriAuth.authHeader() with every /api request.
    $('console-email').textContent = gate.user.email || '';
    $('console-role').textContent = gate.role;
    setStatus('');
    $('console').hidden = false;
  }, function () {
    setStatus("We couldn't check your access. Refresh to try again.", true);
  });
})();
