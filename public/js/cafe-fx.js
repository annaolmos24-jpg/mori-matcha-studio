// Café touches for the Studio pages: a shelf of doodle stickers under each
// page title, corner doodles, the pup mascot with tips, and sparkles on tap.
// All decoration: every page still works without this file.
(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var INK = '#221D5E';

  function sparkPath(x, y, r) {
    var k = r * 0.12;
    return 'M' + x + ' ' + (y - r) + ' C ' + (x + k) + ' ' + (y - k) + ', ' + (x + k) + ' ' + (y - k) + ', ' + (x + r) + ' ' + y +
      ' C ' + (x + k) + ' ' + (y + k) + ', ' + (x + k) + ' ' + (y + k) + ', ' + x + ' ' + (y + r) +
      ' C ' + (x - k) + ' ' + (y + k) + ', ' + (x - k) + ' ' + (y + k) + ', ' + (x - r) + ' ' + y +
      ' C ' + (x - k) + ' ' + (y - k) + ', ' + (x - k) + ' ' + (y - k) + ', ' + x + ' ' + (y - r) + ' Z';
  }
  function spark(x, y, r, fill) {
    return '<path d="' + sparkPath(x, y, r) + '" fill="' + fill + '"/>';
  }
  function flower(x, y, r, fill) {
    var out = '';
    for (var i = 0; i < 5; i++) {
      var a = i * 1.2566 - 1.5708;
      out += '<circle cx="' + (x + r * Math.cos(a)).toFixed(1) + '" cy="' + (y + r * Math.sin(a)).toFixed(1) + '" r="' + (r * 0.62).toFixed(1) + '" fill="' + fill + '"/>';
    }
    return out + '<circle cx="' + x + '" cy="' + y + '" r="' + (r * 0.42).toFixed(1) + '" fill="#FFFAF0"/>';
  }
  function svg(viewBox, body) {
    return '<svg viewBox="' + viewBox + '" aria-hidden="true" focusable="false"><g stroke="' + INK +
      '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' + body + '</g></svg>';
  }

  // Doodle stickers for the shelf. Original drawings, brand colors.
  var ART = {
    cup: svg('0 0 60 60',
      '<path d="M36 4 L41 4 L35 22 L31 22 Z" fill="#F4A3C4"/>' +
      '<path d="M14 18 L46 18 L42 54 C 42 56, 40 57, 38 57 L22 57 C 20 57, 18 56, 18 54 Z" fill="#FFFFFF"/>' +
      '<path d="M16 32 C 24 29, 34 35, 45 30 L42 54 C 42 56, 40 57, 38 57 L22 57 C 20 57, 18 56, 18 54 Z" fill="#8DB255"/>' +
      '<path d="M12 18 L48 18" stroke-width="4"/>' + spark(30, 44, 6, '#FFFAF0')),
    calendar: svg('0 0 60 60',
      '<rect x="7" y="11" width="46" height="44" rx="7" fill="#FFFAF0"/>' +
      '<path d="M7 24 L53 24" /><rect x="7" y="11" width="46" height="13" rx="7" fill="#F4A3C4"/>' +
      '<path d="M19 5 L19 16 M41 5 L41 16"/>' +
      '<rect x="15" y="31" width="9" height="8" rx="2" fill="#BCE56C"/><rect x="28" y="31" width="9" height="8" rx="2" fill="#FFFAF0"/>' +
      '<rect x="15" y="43" width="9" height="8" rx="2" fill="#FFFAF0"/><path d="M30 46 L33 50 L39 42" stroke="#4730EF"/>'),
    crew: svg('0 0 60 60',
      '<circle cx="21" cy="24" r="10" fill="#FFFAF0"/><path d="M6 54 C 6 40, 36 40, 36 54 Z" fill="#4730EF"/>' +
      '<circle cx="41" cy="22" r="9" fill="#FFFAF0"/><path d="M28 52 C 28 38, 54 38, 54 52 Z" fill="#BCE56C"/>' +
      '<path d="M17 24 L17 25 M25 24 L25 25 M18 29 C 20 31, 22 31, 24 29" stroke-width="2.5"/>' +
      '<path d="M38 21 L38 22 M45 21 L45 22 M38 26 C 40 28, 43 28, 45 26" stroke-width="2.5"/>'),
    cart: svg('0 0 60 60',
      '<path d="M6 10 L54 10 L54 20 L6 20 Z" fill="#BCE56C"/>' +
      '<path d="M6 20 Q 12 27 18 20 Q 24 27 30 20 Q 36 27 42 20 Q 48 27 54 20" fill="#BCE56C"/>' +
      '<rect x="10" y="28" width="40" height="20" rx="3" fill="#8DB255"/>' +
      '<path d="M8 28 L52 28" stroke-width="4"/><circle cx="18" cy="52" r="4.5" fill="#FFFAF0"/><circle cx="42" cy="52" r="4.5" fill="#FFFAF0"/>' +
      spark(30, 38, 5, '#FFFAF0')),
    book: svg('0 0 60 60',
      '<path d="M30 14 C 22 8, 12 8, 6 11 L6 50 C 12 47, 22 47, 30 53 Z" fill="#FFFAF0"/>' +
      '<path d="M30 14 C 38 8, 48 8, 54 11 L54 50 C 48 47, 38 47, 30 53 Z" fill="#65B8EA"/>' +
      '<path d="M12 22 L24 22 M12 30 L24 30 M12 38 L20 38" stroke-width="2.5"/>' + spark(42, 30, 7, '#FFFAF0')),
    links: svg('0 0 60 60',
      '<rect x="8" y="14" width="44" height="34" rx="6" fill="#FFFAF0"/><path d="M8 24 L52 24"/>' +
      '<circle cx="14" cy="19" r="1.5" fill="' + INK + '"/><circle cx="20" cy="19" r="1.5" fill="' + INK + '"/>' +
      '<path d="M18 36 C 18 31, 26 31, 26 36 M34 36 C 34 41, 42 41, 42 36 M24 36 L36 36" stroke="#4730EF"/>' +
      spark(50, 50, 7, '#F4A3C4'))
  };

  var SHELF = [
    { href: '/studio.html', art: 'cup', label: 'this week' },
    { href: '/calendar.html', art: 'calendar', label: 'calendar' },
    { href: '/agents.html', art: 'crew', label: 'the team' },
    { href: '/how-it-works.html', art: 'book', label: 'how it works' },
    { href: '/resources.html', art: 'links', label: 'resources' },
    { href: '/', art: 'cart', label: 'café home' }
  ];

  function here() {
    var p = location.pathname.replace(/\/$/, '') || '/';
    if (p === '/studio') p = '/studio.html';
    if (p === '/calendar') p = '/calendar.html';
    if (p === '/agents') p = '/agents.html';
    return p;
  }

  function buildShelf() {
    var head = document.querySelector('.page-head');
    if (!head || head.querySelector('.shelf')) return;
    var nav = document.createElement('nav');
    nav.className = 'shelf';
    nav.setAttribute('aria-label', 'Studio shortcuts');
    var current = here();
    SHELF.forEach(function (s) {
      var a = document.createElement('a');
      a.className = 'sticker';
      a.href = s.href;
      if (s.href === current) a.setAttribute('aria-current', 'page');
      a.innerHTML = ART[s.art] + '<span class="st-label"></span>';
      a.querySelector('.st-label').textContent = s.label;
      nav.appendChild(a);
    });
    var title = head.querySelector('.lede') || head.querySelector('h1');
    if (title && title.nextSibling) head.insertBefore(nav, title.nextSibling);
    else head.appendChild(nav);

    var corner = document.createElement('div');
    corner.className = 'head-doodles';
    corner.setAttribute('aria-hidden', 'true');
    corner.innerHTML = svg('0 0 140 110',
      spark(100, 36, 22, '#4730EF') + spark(128, 78, 10, '#BCE56C') + spark(62, 18, 9, '#F4A3C4') +
      flower(70, 80, 12, '#F4A3C4') + '<path d="M18 60 C 26 52, 34 66, 42 58" fill="none"/>');
    head.appendChild(corner);
  }

  // Pup mascot: tap for a tip.
  var TIPS = [
    'tip: Sundays next to a Monday holiday usually score higher.',
    'tap a score stamp. go on, it is fun.',
    'post the cart day reminder story the morning of.',
    'farmers market days get +15 on the score.',
    'menu photos do best with the cup on the counter, natural light.',
    'reply to every comment within a day. the algorithm notices.',
    'woof. that means "make a matcha reel".'
  ];
  var tipIndex = Math.floor(Math.random() * TIPS.length);

  function buildPup() {
    if (document.querySelector('.pup')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'pup';
    b.setAttribute('aria-label', 'Mori the pup. Tap for a tip.');
    b.setAttribute('aria-expanded', 'false');
    b.innerHTML = svg('0 0 80 80',
      '<path d="M14 28 C 6 30, 4 48, 12 54 C 16 46, 18 38, 18 30 Z" fill="' + INK + '"/>' +
      '<path d="M66 28 C 74 30, 76 48, 68 54 C 64 46, 62 38, 62 30 Z" fill="' + INK + '"/>' +
      '<path d="M16 34 C 16 16, 64 16, 64 34 C 66 54, 56 66, 40 66 C 24 66, 14 54, 16 34 Z" fill="#FFFAF0"/>' +
      '<path d="M28 38 C 30 35, 33 35, 34 38 M46 38 C 47 35, 50 35, 52 38" stroke-width="2.5" fill="none"/>' +
      '<ellipse cx="40" cy="46" rx="4.5" ry="3.5" fill="' + INK + '"/>' +
      '<path d="M40 50 C 38 54, 34 54, 33 52 M40 50 C 42 54, 46 54, 47 52" stroke-width="2.5" fill="none"/>' +
      '<ellipse cx="25" cy="46" rx="4" ry="2.5" fill="#F4A3C4" stroke="none"/><ellipse cx="55" cy="46" rx="4" ry="2.5" fill="#F4A3C4" stroke="none"/>' +
      spark(70, 12, 7, '#BCE56C'));
    var bubble = document.createElement('p');
    bubble.className = 'pup-bubble';
    bubble.id = 'pup-bubble';
    bubble.setAttribute('role', 'status');
    bubble.hidden = true;
    b.setAttribute('aria-controls', 'pup-bubble');
    b.addEventListener('click', function () {
      var open = bubble.hidden;
      if (open) {
        bubble.textContent = TIPS[tipIndex % TIPS.length];
        tipIndex++;
      }
      bubble.hidden = !open;
      b.setAttribute('aria-expanded', String(open));
      b.classList.remove('is-wiggle');
      void b.offsetWidth;
      b.classList.add('is-wiggle');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !bubble.hidden) { bubble.hidden = true; b.setAttribute('aria-expanded', 'false'); }
    });
    document.body.appendChild(bubble);
    document.body.appendChild(b);
  }

  // Sparkles where you tap a sticker, a chip-like button or a score stamp.
  var COLORS = ['#4730EF', '#BCE56C', '#F4A3C4', '#65B8EA'];
  function burst(x, y) {
    if (reduceMotion) return;
    for (var i = 0; i < 6; i++) {
      var s = document.createElement('span');
      s.className = 'sparkle d' + i;
      s.setAttribute('aria-hidden', 'true');
      s.innerHTML = svg('0 0 20 20', spark(10, 10, 8, COLORS[i % COLORS.length]).replace('<path', '<path stroke-width="1.5"'));
      s.style.left = x + 'px';
      s.style.top = y + 'px';
      document.body.appendChild(s);
      setTimeout(function (el) { return function () { el.remove(); }; }(s), 700);
    }
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('.score, .sticker, .pup, .btn, .tabs a, .agent-btn') : null;
    if (!t) return;
    var r = t.getBoundingClientRect();
    burst(e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2);
    if (t.classList.contains('score')) {
      t.classList.remove('is-stamped');
      void t.offsetWidth;
      t.classList.add('is-stamped');
    }
  });

  // No pup on the Agents page: it would sit on top of the chat's Send button.
  function init() { buildShelf(); if (here() !== '/agents.html') buildPup(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
