// Home page: the café counter. Opens the laptop desktop, the receipt and About,
// and fills in the receipt. Edit RECEIPT to change what the cup says.
// Words follow the mori-brand-voice skill.
(function () {
  'use strict';

  var RECEIPT = {
    drinking: 'iced matcha latte, oat milk',
    working: 'the cart, new Instagram posts and this very site',
    listening: 'something chill on the cart speaker'
  };

  // Cart days: Wednesday 8 to 12, Sunday 8 to 10.
  var CART_DAYS = [
    { day: 3, name: 'Wednesday', end: 12, hours: '8 to 12' },
    { day: 0, name: 'Sunday', end: 10, hours: '8 to 10' }
  ];

  function nextCartDay(now) {
    for (var add = 0; add < 8; add++) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add);
      for (var i = 0; i < CART_DAYS.length; i++) {
        var c = CART_DAYS[i];
        if (d.getDay() !== c.day) continue;
        if (add === 0 && now.getHours() >= c.end) continue;
        if (add === 0) return 'today, ' + c.hours;
        if (add === 1) return 'tomorrow, ' + c.hours;
        return c.name + ', ' + c.hours;
      }
    }
    return 'check our Instagram';
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function timeString(now) {
    return now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function fillReceipt() {
    var now = new Date();
    var mm = String(now.getMonth() + 1).padStart(2, '0');
    var dd = String(now.getDate()).padStart(2, '0');
    setText('r-date', mm + '/' + dd + '/' + now.getFullYear());
    setText('r-time', timeString(now));
    // Same order number all day, a new one tomorrow. Just for fun.
    var seed = now.getFullYear() * 372 + now.getMonth() * 31 + now.getDate();
    setText('r-order', '#' + String(1000 + (seed * 7919) % 9000));
    setText('r-drinking', RECEIPT.drinking);
    setText('r-working', RECEIPT.working);
    setText('r-next', nextCartDay(now));
    setText('r-listening', RECEIPT.listening);
  }

  var clockTimer = null;
  function fillDesktop() {
    var now = new Date();
    var day = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    setText('mb-clock', day + '  ' + timeString(now));
    setText('d-next', nextCartDay(now));
  }

  var openers = [];

  function open(id, opener) {
    var dlg = document.getElementById(id);
    if (!dlg || typeof dlg.showModal !== 'function') return;
    if (id === 'receipt-dialog') fillReceipt();
    if (id === 'desktop-dialog') {
      fillDesktop();
      clockTimer = setInterval(fillDesktop, 30000);
    }
    openers.push(opener || null);
    dlg.showModal();
  }

  document.querySelectorAll('[data-open]').forEach(function (btn) {
    btn.addEventListener('click', function () { open(btn.getAttribute('data-open'), btn); });
  });

  // Dock buttons: close the laptop, then open the card.
  document.querySelectorAll('[data-swap]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var desk = document.getElementById('desktop-dialog');
      var target = btn.getAttribute('data-swap');
      var back = openers[openers.length - 1] || null;
      desk.close();
      open(target, back);
    });
  });

  document.querySelectorAll('dialog').forEach(function (dlg) {
    dlg.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { dlg.close(); });
    });
    // Clicking outside a small card closes it
    dlg.addEventListener('click', function (e) {
      if (e.target !== dlg) return;
      var r = dlg.getBoundingClientRect();
      var inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside || dlg.id === 'about-dialog') dlg.close();
    });
    dlg.addEventListener('close', function () {
      if (dlg.id === 'desktop-dialog' && clockTimer) {
        clearInterval(clockTimer);
        clockTimer = null;
      }
      var opener = openers.pop();
      if (opener && !document.querySelector('dialog[open]')) opener.focus();
    });
  });
})();
