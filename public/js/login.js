// login.html behaviour: sign in, sign up, Google, forgot password, new password.
(function () {
  'use strict';

  var auth = window.MoriAuth;
  var $ = function (id) { return document.getElementById(id); };

  var message = $('message');
  var signinPanel = $('signin-panel');
  var resetPanel = $('reset-panel');
  var newpwPanel = $('newpw-panel');
  var signinForm = $('signin-form');
  var signinTitle = $('signin-title');
  var signinSubmit = $('signin-submit');
  var passwordInput = $('signin-password');
  var passwordHint = $('password-hint');
  var modeToggle = $('mode-toggle');
  var forgotToggle = $('forgot-toggle');

  var mode = 'signin'; // or 'signup'

  function say(text, isError) {
    message.textContent = text;
    message.classList.toggle('is-error', !!isError);
    message.classList.toggle('is-ok', !isError && !!text);
  }

  function show(panel) {
    [signinPanel, resetPanel, newpwPanel].forEach(function (p) { p.hidden = p !== panel; });
    forgotToggle.setAttribute('aria-expanded', String(panel === resetPanel));
    var first = panel.querySelector('input');
    if (first) first.focus();
  }

  function busy(form, on) {
    Array.prototype.forEach.call(form.querySelectorAll('button, input'), function (el) { el.disabled = on; });
    form.setAttribute('aria-busy', String(on));
  }

  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }

  function goNext() { window.location.replace(auth.nextFromQuery()); }

  if (!auth || !auth.isConfigured()) {
    say("Sign-in isn't set up yet. Add the Supabase URL and publishable key to js/supabase-config.js.", true);
    Array.prototype.forEach.call(document.querySelectorAll('form, .btn'), function (el) {
      if (el.tagName === 'FORM') busy(el, true); else el.disabled = true;
    });
    return;
  }

  // ---- Mode toggle (sign in <-> create account) ----------------------------
  modeToggle.addEventListener('click', function () {
    mode = mode === 'signin' ? 'signup' : 'signin';
    var signup = mode === 'signup';
    signinTitle.textContent = signup ? 'Create your account' : 'Welcome back';
    signinSubmit.textContent = signup ? 'Create account' : 'Sign in';
    modeToggle.textContent = signup ? 'Already have an account? Sign in' : 'New here? Create an account';
    passwordInput.setAttribute('autocomplete', signup ? 'new-password' : 'current-password');
    passwordHint.hidden = !signup;
    say('');
  });

  // ---- Email + password ----------------------------------------------------
  signinForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var email = signinForm.email.value.trim();
    var password = signinForm.password.value;
    if (!validEmail(email)) return say('Please enter a valid email.', true);
    if (password.length < 8) return say('Passwords need at least 8 characters.', true);

    busy(signinForm, true);
    var call = mode === 'signup' ? auth.signUpWithEmail(email, password) : auth.signInWithEmail(email, password);
    call.then(function (res) {
      busy(signinForm, false);
      if (mode === 'signup') {
        if (res.error) {
          // Only show Supabase's text for password rules. Anything else gets a
          // generic reply so the form never confirms that an email is registered.
          var weak = res.error.code === 'weak_password' || /password/i.test(res.error.message || '');
          return say(weak ? res.error.message : "We couldn't create that account. Try again, or sign in if you already have one.", true);
        }
        if (res.data && res.data.session) return goNext(); // email confirmation is off
        signinForm.reset();
        return say('Almost there! Check your email for a link to confirm your account.');
      }
      if (res.error) {
        // Same message for wrong password, unknown email or unconfirmed email.
        return say("That email and password didn't work. If you just signed up, confirm your email first.", true);
      }
      goNext();
    }, function () {
      busy(signinForm, false);
      say('Something went wrong. Check your connection and try again.', true);
    });
  });

  // ---- Google --------------------------------------------------------------
  $('google-button').addEventListener('click', function () {
    var btn = this;
    btn.disabled = true;
    say('Taking you to Google...');
    auth.signInWithGoogle().then(function (res) {
      if (res && res.error) {
        btn.disabled = false;
        say("Google sign-in didn't start. Try again in a moment.", true);
      }
    });
  });

  // ---- Forgot password -----------------------------------------------------
  forgotToggle.addEventListener('click', function () {
    $('reset-email').value = signinForm.email.value.trim();
    say('');
    show(resetPanel);
  });
  $('reset-back').addEventListener('click', function () { say(''); show(signinPanel); });

  $('reset-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.target;
    var email = form.email.value.trim();
    if (!validEmail(email)) return say('Please enter a valid email.', true);
    busy(form, true);
    auth.sendPasswordReset(email).then(function () {
      busy(form, false);
      // Same reply whether or not the account exists.
      say('If that email has an account, a reset link is on its way.');
    }, function () {
      busy(form, false);
      say('Something went wrong. Try again in a moment.', true);
    });
  });

  // ---- New password after the reset link -----------------------------------
  auth.onPasswordRecovery(function () {
    say('');
    show(newpwPanel);
  });

  $('newpw-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.target;
    var pw = form.password.value;
    if (pw.length < 8) return say('Passwords need at least 8 characters.', true);
    if (pw !== form.confirm.value) return say("Those passwords don't match.", true);
    busy(form, true);
    auth.updatePassword(pw).then(function (res) {
      busy(form, false);
      if (res.error) return say(res.error.message || "We couldn't save that password. Try again.", true);
      form.reset();
      say('Password saved. Taking you in...');
      setTimeout(goNext, 1200);
    }, function () {
      busy(form, false);
      say('Something went wrong. Try again in a moment.', true);
    });
  });

  // ---- Expired or invalid email link ----------------------------------------
  var linkError = auth.urlAuthError();
  if (linkError) {
    say(linkError.code === 'otp_expired'
      ? 'That email link has expired. Request a new one below.'
      : "That sign-in link didn't work. Please try again.", true);
    // Drop the error from the address bar, keep only ?next=.
    var keepNext = new URLSearchParams(window.location.search).get('next');
    history.replaceState(null, '', window.location.pathname + (keepNext ? '?next=' + encodeURIComponent(keepNext) : ''));
  }

  // ---- Already signed in? Skip the form. -----------------------------------
  auth.getSession().then(function (session) {
    if (session && !auth.isInRecovery()) goNext();
  });
})();
