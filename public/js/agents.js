// Agent Console (agents.html). super_admin gate first (UX only; every /api
// function re-checks on the server). Rule: no private /api calls unless the
// gate says status === 'ok'. Signed out: a guest demo that only reads
// /api/agents-public and answers with sample text, never chat or approve.
// All agent text goes in with textContent.
(function () {
  'use strict';

  var auth = window.MoriAuth;
  var Diff = window.MoriDiff;
  var $ = function (id) { return document.getElementById(id); };
  var status = $('status');
  var MAX_CHARS = 8000;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function setStatus(text, isError) {
    status.textContent = '';
    if (!text) return;
    var pill = el('span', 'pill' + (isError ? ' is-warn' : ''));
    pill.appendChild(el('span', 'pill-dot'));
    pill.appendChild(document.createTextNode(text));
    status.appendChild(pill);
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

  // ---- API ---------------------------------------------------------------
  function api(path, options) {
    options = options || {};
    return auth.authHeader().then(function (h) {
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, 90000);
      var headers = Object.assign({ Accept: 'application/json' }, h);
      if (options.body) headers['Content-Type'] = 'application/json';
      return fetch(path, {
        method: options.method || 'GET',
        headers: headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: ctrl.signal,
      }).then(function (res) {
        clearTimeout(timer);
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) {
            var err = new Error(data.error || ('Request failed (' + res.status + ')'));
            err.status = res.status;
            err.data = data;
            throw err;
          }
          return data;
        });
      }, function (e) {
        clearTimeout(timer);
        throw new Error(e && e.name === 'AbortError' ? 'The agent took too long. Try again.' : "Couldn't reach the Studio. Check your connection.");
      });
    });
  }

  // ---- State -------------------------------------------------------------
  var agents = [];
  var current = null;
  var histories = {};
  var pending = null; // { agent, summary, files: [...] }
  var busy = false;
  var guest = false; // signed out: guest demo, never calls chat or approve

  // ---- Guest demo replies (no API, no AI): one sample per agent ------------
  var SAMPLES = {
    'orchestrator': 'Here is how I would run that. Wave 1: Cami checks the calendar and Juno drafts the caption, in parallel. Wave 2: Sable designs the post. Wave 3: Isla reviews voice and visuals before it reaches Oriana. I would also save a short plan note for the team.',
    'content-coordinator': 'I would line this up with the next cart days (Wednesday 8 to 12, Sunday 8 to 10) and any farmers market dates, then mark it as drafted on the calendar so the team knows what is next.',
    'copywriter': 'Sample caption: Your Sunday reset is waiting at the cart. Iced matcha, oat milk, sunshine. See you 8 to 10 in Parkland. I would also give you two shorter versions for stories.',
    'brand-strategist': 'Brand check: keep it warm and simple, lead with the drink, and use the Mori green and cobalt. No exclamation overload. I would approve this direction with one tweak to the opening line.',
    'creator-influencer': 'Reel idea: a 7 second pour shot of the matcha over star ice, then the cup on the counter. Hook on screen: Parkland, your matcha cart is open. I would add the shot list to the content folder.',
    'graphic-designer': 'Layout idea: cream background, the cup centered, the logo top left, and the cart hours in a green pill at the bottom. Sized 1080 by 1350 for the feed, ready to build in Canva.',
    'community-manager': 'Sample reply: Thank you so much! We are at the cart Wednesday 8 to 12 and Sunday 8 to 10. Come say hi. I would also add this question to the FAQ.',
    'analytics-manager': 'Once sales data is connected, I would compare cart days with and without a reminder story the morning of, and report which posts brought the most visits.',
    'influencer-partnerships': 'I would start with three South Florida micro creators who post about local cafes, draft a friendly pitch for each, and track replies in the partnerships sheet.',
  };
  function demoReply(agent, text) {
    var body = SAMPLES[agent.name] || ('As the ' + agent.name.replace(/-/g, ' ') + ', I would take this on using my skills (' + (agent.skills.join(', ') || 'general') + ') and the notes in my knowledge folder, then hand the result to Maya for review.');
    return 'Demo reply: ' + body;
  }
  function demoProposal(agent, text) {
    var path = 'knowledge/' + agent.name + '/notes/guest-demo-request.md';
    var content = '# Request from the guest demo\n\n' +
      '- Agent: ' + agent.displayName + ' (' + agent.name + ')\n' +
      '- Request: ' + text.replace(/\s+/g, ' ').slice(0, 300) + '\n' +
      '- Status: drafted, waiting for Oriana\'s approval\n';
    return {
      summary: 'Save the request as a note for ' + agent.displayName + '.',
      proposal: { files: [{ path: path, allowed: true, isNew: true, oldContent: '', newContent: content, reason: 'Sample change for the demo. Agents can only edit content and notes.' }] },
    };
  }

  function initials(name) { return (name || '?').slice(0, 1).toUpperCase(); }

  function renderAgents() {
    var ul = $('agent-list');
    ul.textContent = '';
    $('team-count').textContent = '(' + agents.length + ')';
    agents.forEach(function (a) {
      var li = el('li');
      var b = el('button', 'agent-btn');
      b.type = 'button';
      b.setAttribute('aria-pressed', current && current.name === a.name ? 'true' : 'false');
      b.dataset.agent = a.name;
      b.appendChild(el('span', 'avatar', initials(a.displayName)));
      var txt = el('span');
      var who = el('span', 'who', a.displayName);
      who.appendChild(el('span', 'model is-' + a.model, a.model));
      txt.appendChild(who);
      txt.appendChild(el('span', 'role', a.name));
      b.appendChild(txt);
      b.addEventListener('click', function () { selectAgent(a.name); });
      li.appendChild(b);
      ul.appendChild(li);
    });
  }

  function selectAgent(name) {
    if (busy) return;
    current = agents.filter(function (a) { return a.name === name; })[0] || null;
    if (!current) return;
    Array.prototype.forEach.call(document.querySelectorAll('.agent-btn'), function (b) {
      b.setAttribute('aria-pressed', b.dataset.agent === name ? 'true' : 'false');
    });
    $('agent-name').textContent = current.displayName + ', ' + current.name;
    $('agent-desc').textContent = current.description;
    $('agent-model').textContent = current.model + ' (' + current.modelId + ')';
    $('agent-personality').textContent = current.personality;
    $('agent-skills').textContent = current.skills.join(', ') || 'none';
    var kl = $('agent-knowledge');
    kl.textContent = '';
    (current.knowledgeFiles.length ? current.knowledgeFiles : ['(empty)']).forEach(function (f) {
      var li = el('li');
      li.appendChild(el('code', null, f));
      kl.appendChild(li);
    });
    $('agent-facts').hidden = false;
    $('composer').hidden = false;
    $('prompt').placeholder = 'Message ' + current.displayName + '...';
    if (window.matchMedia('(max-width: 959px)').matches) $('team').open = false;
    renderChat();
    clearProposal();
    $('agent-name').focus();
  }

  function renderChat() {
    var box = $('chat');
    box.textContent = '';
    (histories[current.name] || []).forEach(function (m) { box.appendChild(bubble(m)); });
    box.scrollTop = box.scrollHeight;
  }

  function bubble(m) {
    var b = el('div', 'msg ' + (m.error ? 'msg-error' : m.role === 'user' ? 'msg-user' : 'msg-agent'));
    b.appendChild(el('span', 'who', m.error ? 'Error' : m.role === 'user' ? 'You' : current.displayName));
    b.appendChild(document.createTextNode(m.content));
    return b;
  }

  function addMessage(m) {
    var h = histories[current.name] = histories[current.name] || [];
    h.push(m);
    var box = $('chat');
    box.appendChild(bubble(m));
    box.scrollTop = box.scrollHeight;
  }

  // ---- Proposal and diff ----------------------------------------------------
  function clearProposal() {
    pending = null;
    $('proposal').hidden = true;
    $('proposal-files').textContent = '';
    $('result').hidden = true;
    $('result').className = 'result';
  }

  function renderDiff(file) {
    var pre = el('pre', 'diff');
    // Scrollable, so it must be reachable by keyboard (WCAG 2.1.1).
    pre.tabIndex = 0;
    pre.setAttribute('aria-label', 'Changes to ' + file.path);
    var lines = Diff.withContext(Diff.diffLines(file.oldContent || '', file.newContent), 3);
    lines.forEach(function (l) {
      var span;
      if (l.type === 'gap') {
        span = el('span', 'ln gap', '... ' + l.count + ' unchanged line' + (l.count === 1 ? '' : 's') + ' ...');
      } else {
        var mark = l.type === 'add' ? '+ ' : l.type === 'del' ? '- ' : '  ';
        span = el('span', 'ln ' + (l.type === 'add' ? 'add' : l.type === 'del' ? 'del' : ''));
        if (l.type !== 'same') span.appendChild(el('span', 'visually-hidden', l.type === 'add' ? 'added: ' : 'removed: '));
        span.appendChild(document.createTextNode(mark + l.text));
      }
      pre.appendChild(span);
    });
    return pre;
  }

  function showProposal(agentName, data) {
    var files = data.proposal.files;
    var ok = files.filter(function (f) { return f.allowed; });
    pending = { agent: agentName, summary: data.summary || '', files: ok };
    $('proposal-summary').textContent = (data.summary || 'The agent proposed these changes.') + ' Review the diff, then approve or discard.';
    var root = $('proposal-files');
    root.textContent = '';
    files.forEach(function (f) {
      var box = el('div', 'file');
      var head = el('div', 'file-head');
      head.appendChild(el('span', null, f.path || '(no path)'));
      if (f.allowed) {
        var s = Diff.stats(Diff.diffLines(f.oldContent || '', f.newContent));
        head.appendChild(el('span', 'tag' + (f.isNew ? ' tag-osaka' : ' tag-line'), (f.isNew ? 'new file, ' : '') + s.added + ' added, ' + s.removed + ' removed'));
      } else {
        head.appendChild(el('span', 'tag tag-line', 'blocked'));
      }
      box.appendChild(head);
      if (f.reason) box.appendChild(el('p', 'file-reason', f.reason));
      if (f.allowed) box.appendChild(renderDiff(f));
      else box.appendChild(el('p', 'blocked', 'Not included: ' + f.blockedReason));
      root.appendChild(box);
    });
    var approve = $('approve');
    approve.disabled = !ok.length;
    approve.textContent = ok.length ? 'Approve and commit ' + ok.length + (ok.length === 1 ? ' file' : ' files') : 'Nothing to approve';
    $('discard').disabled = false;
    $('result').hidden = true;
    $('proposal').hidden = false;
    $('proposal-title').focus();
  }

  function showResult(text, isError, links) {
    var r = $('result');
    r.textContent = '';
    r.className = 'result' + (isError ? ' is-error' : '');
    r.appendChild(el('p', null, text));
    (links || []).forEach(function (c) {
      if (!c.commitUrl || !/^https:\/\/github\.com\//.test(c.commitUrl)) return;
      var p = el('p');
      var a = el('a', null, 'View commit for ' + c.path);
      a.href = c.commitUrl;
      a.rel = 'noopener noreferrer';
      a.target = '_blank';
      p.appendChild(a);
      r.appendChild(p);
    });
    r.hidden = false;
  }

  $('approve').addEventListener('click', function () {
    if (!pending || busy || !pending.files.length) return;
    if (guest) {
      $('approve').disabled = true;
      $('approve').textContent = 'Approved (demo)';
      $('discard').disabled = true;
      showResult('Demo only, nothing was saved. In the live Studio, Approve commits this change to GitHub and the site redeploys in a minute or two.', false);
      pending = null;
      return;
    }
    var n = pending.files.length;
    if (n > 3 && !window.confirm('Commit ' + n + ' files to main? The site redeploys after.')) return;
    busy = true;
    var approve = $('approve');
    approve.disabled = true;
    $('discard').disabled = true;
    approve.textContent = 'Committing...';
    setStatus('Committing to GitHub...');
    api('/api/approve', {
      method: 'POST',
      body: {
        agent: pending.agent,
        summary: pending.summary,
        files: pending.files.map(function (f) { return { path: f.path, content: f.newContent, baseSha: f.baseSha }; }),
      },
    }).then(function (data) {
      busy = false;
      approve.textContent = 'Committed';
      setStatus('');
      showResult('Committed, redeploying. Netlify picks it up in a minute or two.', false, data.commits);
      pending = null;
    }, function (err) {
      busy = false;
      setStatus('');
      var done = err.data && err.data.commits && err.data.commits.length ? ' Already committed: ' + err.data.commits.map(function (c) { return c.path; }).join(', ') + '.' : '';
      showResult(err.message + done, true, err.data && err.data.commits);
      approve.textContent = 'Try again';
      approve.disabled = err.status === 409;
      $('discard').disabled = false;
    });
  });

  $('discard').addEventListener('click', function () {
    if (busy) return;
    clearProposal();
    setStatus('Change discarded. Nothing was committed.');
    $('prompt').focus();
  });

  // ---- Composer ---------------------------------------------------------------
  var prompt = $('prompt');
  prompt.addEventListener('input', function () {
    $('counter').textContent = prompt.value.length + ' / ' + MAX_CHARS;
  });
  prompt.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('composer').requestSubmit();
  });

  $('composer').addEventListener('submit', function (e) {
    e.preventDefault();
    var text = prompt.value.trim();
    if (!current || !text || busy) return;
    if (text.length > MAX_CHARS) { setStatus('Messages are limited to ' + MAX_CHARS + ' characters.', true); return; }
    var agent = current;
    busy = true;
    $('send').disabled = true;
    $('approve').disabled = true;
    addMessage({ role: 'user', content: text });
    prompt.value = '';
    $('counter').textContent = '0 / ' + MAX_CHARS;
    setStatus(agent.displayName + ' is thinking...');
    if (guest) {
      setTimeout(function () {
        busy = false;
        $('send').disabled = false;
        setStatus('');
        if (current !== agent) return;
        var data = demoProposal(agent, text);
        addMessage({ role: 'assistant', content: demoReply(agent, text) + '\n\n(Proposed changes to: ' + data.proposal.files[0].path + ')' });
        showProposal(agent.name, data);
      }, 700);
      return;
    }
    var history = histories[agent.name].filter(function (m) { return !m.error; }).map(function (m) { return { role: m.role, content: m.content }; });
    api('/api/agent-chat', { method: 'POST', body: { agent: agent.name, messages: history } }).then(function (data) {
      busy = false;
      $('send').disabled = false;
      setStatus('');
      if (current !== agent) return;
      var note = data.proposal ? '\n\n(Proposed changes to: ' + data.proposal.files.map(function (f) { return f.path; }).join(', ') + ')' : '';
      addMessage({ role: 'assistant', content: (data.reply || '') + note });
      if (data.proposal) showProposal(agent.name, data);
      else if (pending) $('approve').disabled = false;
    }, function (err) {
      busy = false;
      $('send').disabled = false;
      setStatus('');
      if (pending) $('approve').disabled = false;
      // Drop the unanswered message so the next send keeps roles alternating.
      var h = histories[agent.name];
      if (h.length && h[h.length - 1].role === 'user') prompt.value = h.pop().content;
      if (current === agent) { renderChat(); addMessage({ role: 'assistant', error: true, content: err.message }); }
    });
  });

  // ---- Gate ----------------------------------------------------------------------
  function sortTeam(list) {
    // Maya (orchestrator) first: she is the team's entry point.
    return (list || []).slice().sort(function (a, b) {
      return (b.name === 'orchestrator') - (a.name === 'orchestrator') || a.displayName.localeCompare(b.displayName);
    });
  }

  function startGuest() {
    guest = true;
    $('guest-note').hidden = false;
    $('console-who').hidden = true;
    $('console').hidden = false;
    setStatus('Loading the team...');
    fetch('/api/agents-public', { headers: { Accept: 'application/json' }, credentials: 'omit' })
      .then(function (res) { if (!res.ok) throw new Error('Request failed (' + res.status + ')'); return res.json(); })
      .then(function (data) { agents = sortTeam(data.agents); renderAgents(); setStatus(''); },
        function (err) { setStatus("Couldn't load the team: " + err.message, true); });
  }

  auth.requireSuperAdmin('agents.html', { redirect: false }).then(function (gate) {
    if (gate.status === 'not-configured') {
      setStatus("Sign-in isn't set up yet. See docs/supabase-auth-setup.md.", true);
      return;
    }
    if (gate.status === 'signed-out') {
      startGuest();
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

    $('console-email').textContent = gate.user.email || '';
    $('console-role').textContent = gate.role;
    setStatus('Loading the team...');
    $('console').hidden = false;
    api('/api/agents').then(function (data) {
      agents = sortTeam(data.agents);
      renderAgents();
      setStatus('');
    }, function (err) {
      setStatus("Couldn't load the team: " + err.message, true);
    });
  }, function () {
    setStatus("We couldn't check your access. Refresh to try again.", true);
  });
})();
