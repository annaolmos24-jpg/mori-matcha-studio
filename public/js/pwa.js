// Registers the service worker and offers install (Chromium prompt, or the
// iPhone Share > Add to Home Screen hint). Loaded on every Studio page.
(function () {
  'use strict';
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () { /* offline support is a bonus */ });
    });
  }

  var box = document.getElementById('install');
  if (!box) return;
  var btn = document.getElementById('install-btn');
  var text = document.getElementById('install-text');
  var KEY = 'mori-install-dismissed';
  var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  var dismissed = false;
  try { dismissed = localStorage.getItem(KEY) === '1'; } catch (e) { /* ignore */ }
  if (standalone || dismissed) return;

  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
    box.hidden = false;
  });
  btn.addEventListener('click', function () {
    if (!deferred) return;
    deferred.prompt();
    deferred.userChoice.finally(function () { deferred = null; box.hidden = true; });
  });
  document.getElementById('install-dismiss').addEventListener('click', function () {
    box.hidden = true;
    try { localStorage.setItem(KEY, '1'); } catch (e) { /* ignore */ }
  });

  var ua = navigator.userAgent || '';
  var iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (iOS) {
    text.textContent = 'Install the Studio: tap Share, then Add to Home Screen.';
    box.hidden = false;
  }
  window.addEventListener('appinstalled', function () { box.hidden = true; });
})();
