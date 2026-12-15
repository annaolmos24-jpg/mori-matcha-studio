// agents.html: super_admin gate, then the Agent Console.
// The gate is UX only; /api/agent-chat and /api/approve enforce access themselves.
// Rule: no /api calls unless the gate says status === 'ok'.
// All agent text is shown with textContent, never as HTML.
(function () {
  'use strict';

  var auth = window.MoriAuth;
  var $ = function (id) { return document.getElementById(id); };
  var status = $('status');

  var AGENTS = [
    { id: 'orchestrator', name: 'Maya', role: 'Social Media Manager. Plans across the whole team.' },
    { id: 'content-coordinator', name: 'Cami', role: 'Content calendar and posting schedule.' },
    { id: 'copywriter', name: 'Juno', role: 'Captions, hooks, hashtags and promo copy.' },
    { id: 'brand-strategist', name: 'Isla', role: 'Brand strategy and final voice review.' },
    { id: 'graphic-designer', name: 'Sable', role: 'Post, carousel, story and flyer layouts.' },
    { id: 'creator-influencer', name: 'Luz', role: 'Reels and TikTok ideas, shot lists, hooks.' },
    { id: 'influencer-partnerships', name: 'Rio', role: 'Collabs with local creators and businesses.' },
    { id: 'community-manager', name: 'Nico', role: 'Replies to comments, DMs and reviews.' },
    { id: 'analytics-manager', name: 'Quinn', role: 'Weekly reports and what to post more of.' },
    { id: 'ux-designer', name: 'Wren', role: 'App and website user experience.' },
    { id: 'agent-builder', name: 'Theo', role: 'Creates and improves agents and skills.' },
    { id: 'web-architect', name: 'Atlas', role: 'App architecture and big technical calls.' },
    { id: 'web-developer', name: 'Kai', role: 'Builds the Studio screens and website.' },
    { id: 'security-engineer', name: 'Vera', role: 'Security reviews for keys, login and commits.' },
    { id: 'qa-engineer', name: 'Hugo', role: 'Testing on phone and desktop.' },
    { id: 'netlify-engineer', name: 'Remy', role: 'Netlify hosting and deploy settings.' },
    { id: 'supabase-auth-engineer', name: 'Sol', role: 'Sign-in, roles and the database rules.' },
  ];

  var STORE_PREFIX = 'mori.agentChat.';
  var current = null;     // agent id
  var history = [];       // [{ role, content, note? }]
  var proposal = null;    // last proposal from the server
  var busy = false;
  var confirmArmed = false;

  function setStatus(text, isError) {
    status.textContent = text;
    status.classList.toggle('is-error', !!isError);
    status.hidden = !text;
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

  // ---------- storage (this browser only) ----------

  function load(agent) {
    try {
      var raw = window.localStorage.getItem(STORE_PREFIX + agent);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }
  function save() {
    try { window.localStorage.setItem(STORE_PREFIX + current, JSON.stringify(history.slice(-60))); } catch (e) { /* private mode */ }
  }

  // ---------- rendering ----------

  function agentInfo(id) {
    for (var i = 0; i < AGENTS.length; i++) if (AGENTS[i].id === id) return AGENTS[i];
    return AGENTS[0];
  }

  function bubble(role, text, extraClass) {
    var li = document.createElement('li');
    li.className = 'msg msg-' + role + (extraClass ? ' ' + extraClass : '');
    var who = document.createElement('span');
    who.className = 'msg-who';
    who.textContent = role === 'user' ? 'You' : agentInfo(current).name;
    var body = document.createElement('p');
    body.className = 'msg-text';
    body.textContent = text;
    li.appendChild(who);
    li.appendChild(body);
    return li;
  }

  function renderLog() {
    var log = $('log');
    log.textContent = '';
    if (!history.length) {
      var info = agentInfo(current);
      var hello = document.createElement('li');
      hello.className = 'msg msg-empty';
      hello.textContent = 'Say hi to ' + info.name + '. ' + info.role;
      log.appendChild(hello);
    }
    history.forEach(function (m) {
      if (m.note) {
        var li = document.createElement('li');
        li.className = 'msg msg-note';
        li.textContent = m.content;
        log.appendChild(li);
      } else {
        log.appendChild(bubble(m.role, m.content));
      }
    });
    log.scrollTop = log.scrollHeight;
  }

  function addNote(text) {
    history.push({ role: 'user', content: text, note: true });
    save();
    renderLog();
  }

  function showError(text) {
    var li = document.createElement('li');
    li.className = 'msg msg-error';
    li.textContent = text;
    $('log').appendChild(li);
    $('log').scrollTop = $('log').scrollHeight;
  }

  function renderProposal() {
    var box = $('proposal');
    confirmArmed = false;
    $('approve').textContent = 'Approve and commit';
    if (!proposal) { box.hidden = true; return; }

    $('proposal-summary').textContent = agentInfo(proposal.agent).name + ': ' + proposal.summary;

    var rej = $('proposal-rejected');
    rej.textContent = '';
    (proposal.rejected || []).forEach(function (r) {
      var li = document.createElement('li');
      li.textContent = 'Blocked ' + r.path + ': ' + r.reason;
      rej.appendChild(li);
    });
    rej.hidden = !(proposal.rejected || []).length;

    var files = $('proposal-files');
    files.textContent = '';
    proposal.files.forEach(function (f) {
      var details = document.createElement('details');
      details.className = 'file';
      details.open = proposal.files.length <= 3;
      var summary = document.createElement('summary');
      var tag = document.createElement('span');
      tag.className = 'file-tag ' + (f.oldContent === null ? 'is-new' : 'is-edit');
      tag.textContent = f.oldContent === null ? 'new' : 'edit';
      var name = document.createElement('code');
      name.textContent = f.path;
      summary.appendChild(tag);
      summary.appendChild(name);
      details.appendChild(summary);
      if (f.reason) {
        var why = document.createElement('p');
        why.className = 'file-why';
        why.textContent = f.reason;
        details.appendChild(why);
      }
      var pre = document.createElement('pre');
      pre.className = 'diff';
      var rows = window.MoriDiff.hunks(window.MoriDiff.lines(f.oldContent, f.newContent), 3);
      rows.forEach(function (r) {
        var line = document.createElement('span');
        if (r.type === 'skip') {
          line.className = 'd-skip';
          line.textContent = '  ... ' + r.count + ' unchanged line' + (r.count === 1 ? '' : 's');
        } else {
          line.className = 'd-' + r.type;
          line.textContent = (r.type === 'add' ? '+ ' : r.type === 'del' ? '- ' : '  ') + r.text;
        }
        pre.appendChild(line);
      });
      details.appendChild(pre);
      files.appendChild(details);
    });

    var canApprove = proposal.files.length > 0;
    $('approve').hidden = !canApprove;
    $('approve-note').hidden = !canApprove;
    box.hidden = false;
    box.scrollIntoView({ block: 'nearest' });
  }

  function setBusy(on, label) {
    busy = on;
    $('send').disabled = on;
    $('approve').disabled = on;
    $('discard').disabled = on;
    $('agent').disabled = on;
    $('send').textContent = on && label ? label : 'Send';
  }

  // ---------- API ----------

  function api(path, body) {
    return auth.authHeader().then(function (headers) {
      headers['Content-Type'] = 'application/json';
      return fetch(path, { method: 'POST', headers: headers, body: JSON.stringify(body), cache: 'no-store' });
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { status: res.status, data: data };
      });
    });
  }

  function friendly(res) {
    if (res.status === 401) return 'Your session ended. Refresh and sign in again.';
    if (res.status === 403) return "This account can't use the agents.";
    return (res.data && res.data.error) || 'Something went wrong. Try again.';
  }

  // ---------- actions ----------

  function selectAgent(id) {
    current = agentInfo(id).id;
    history = load(current);
    proposal = null;
    $('agent').value = current;
    $('agent-about').textContent = agentInfo(current).role;
    try { window.localStorage.setItem(STORE_PREFIX + 'last', current); } catch (e) { /* ignore */ }
    renderLog();
    renderProposal();
  }

  function send(text) {
    if (busy) return;
    history.push({ role: 'user', content: text });
    save();
    renderLog();
    var typing = bubble('assistant', 'thinking...', 'msg-typing');
    $('log').appendChild(typing);
    $('log').scrollTop = $('log').scrollHeight;
    setBusy(true, 'Thinking...');

    var messages = history.map(function (m) { return { role: m.role, content: m.content }; });
    api('/api/agent-chat', { agent: current, messages: messages }).then(function (res) {
      typing.remove();
      if (res.status !== 200) {
        history.pop();           // let her try the same message again
        save();
        renderLog();
        $('input').value = text;
        showError(friendly(res));
        return;
      }
      var reply = res.data.reply || '';
      if (res.data.note) reply = reply ? reply + '\n\n(' + res.data.note + ')' : res.data.note;
      history.push({ role: 'assistant', content: reply || '(no reply)' });
      save();
      renderLog();
      proposal = res.data.proposal || null;
      renderProposal();
    }, function () {
      typing.remove();
      history.pop();
      save();
      renderLog();
      $('input').value = text;
      showError("Couldn't reach the Studio. Check your connection and try again.");
    }).then(function () { setBusy(false); });
  }

  function approve() {
    if (busy || !proposal || !proposal.files.length) return;
    if (proposal.files.length > 3 && !confirmArmed) {
      confirmArmed = true;
      $('approve').textContent = 'Yes, commit ' + proposal.files.length + ' files';
      return;
    }
    setBusy(true);
    $('approve').textContent = 'Committing...';
    var p = proposal;
    api('/api/approve', {
      agent: p.agent,
      summary: p.summary,
      files: p.files.map(function (f) { return { path: f.path, newContent: f.newContent, baseSha: f.baseSha }; }),
    }).then(function (res) {
      if (res.status !== 200) {
        showError(friendly(res));
        $('approve').textContent = 'Approve and commit';
        confirmArmed = false;
        return;
      }
      proposal = null;
      renderProposal();
      addNote('Approved and committed: ' + p.summary + ' (' + res.data.files.length + ' file' +
        (res.data.files.length === 1 ? '' : 's') + '). Netlify is redeploying.');
      var link = document.createElement('li');
      link.className = 'msg msg-note';
      var a = document.createElement('a');
      a.href = res.data.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = 'See the commit on GitHub';
      link.appendChild(a);
      $('log').appendChild(link);
    }, function () {
      showError("Couldn't reach the Studio. Nothing was committed.");
    }).then(function () { setBusy(false); });
  }

  function discard() {
    if (busy || !proposal) return;
    var s = proposal.summary;
    proposal = null;
    renderProposal();
    addNote('Discarded the proposed changes: ' + s + '.');
  }

  // ---------- start ----------

  auth.requireSuperAdmin('agents.html').then(function (gate) {
    if (gate.status === 'not-configured') { setStatus("Sign-in isn't set up yet. See docs/supabase-auth-setup.md.", true); return; }
    if (gate.status === 'signed-out') { setStatus('Taking you to sign in...'); return; }
    if (gate.status === 'error') { setStatus("We couldn't check your access. Refresh to try again.", true); return; }
    if (gate.status !== 'ok') {
      $('no-access-email').textContent = gate.user.email || '';
      setStatus('');
      $('no-access').hidden = false;
      $('no-access-title').focus();
      return;
    }

    $('console-email').textContent = gate.user.email || '';
    $('console-role').textContent = gate.role;
    $('who').hidden = false;
    setStatus('');

    var select = $('agent');
    AGENTS.forEach(function (a) {
      var opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = a.name + ' (' + a.id.replace(/-/g, ' ') + ')';
      select.appendChild(opt);
    });
    var last = null;
    try { last = window.localStorage.getItem(STORE_PREFIX + 'last'); } catch (e) { /* ignore */ }
    selectAgent(last || 'orchestrator');
    $('console').hidden = false;

    select.addEventListener('change', function () { selectAgent(select.value); });
    $('clear').addEventListener('click', function () {
      if (busy) return;
      history = [];
      proposal = null;
      save();
      renderLog();
      renderProposal();
    });
    $('composer').addEventListener('submit', function (e) {
      e.preventDefault();
      var text = $('input').value.trim();
      if (!text) return;
      $('input').value = '';
      send(text);
    });
    $('input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $('composer').requestSubmit(); }
    });
    $('approve').addEventListener('click', approve);
    $('discard').addEventListener('click', discard);
  }, function () {
    setStatus("We couldn't check your access. Refresh to try again.", true);
  });
})();
