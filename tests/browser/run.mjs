// Real-browser QA suite (Playwright + Chromium). Run: npm run test:browser
// - Serves public/ with the real _headers CSP and the real function handlers
//   (mocked Supabase, Claude, GitHub; see server.mjs). Nager.Date and the
//   Supabase REST/Auth hosts are mocked with page routes. No network.
// - Covers phone layout (390x844), footer links, This Week, calendar,
//   manifest, service worker + offline, the super_admin gate, the Agent
//   Console chat, diff and Approve (success, blocked file, 409), and axe-core.
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { start, state, ADMIN_TOKEN, USER_TOKEN, ADMIN, USER } from './server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const V4_2027 = readFileSync(new URL('../fixtures/nager-v4-us-2027.json', import.meta.url), 'utf8');
const SHOTS = process.env.SHOTS_DIR || null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`ok - ${name}`);
  } catch (err) {
    results.push({ name, ok: false, err });
    console.log(`not ok - ${name}\n  ${String(err && err.stack || err).split('\n').slice(0, 4).join('\n  ')}`);
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const V4_2026 = JSON.stringify([
  { date: '2026-12-25', name: 'Christmas Day', countryCode: 'US', subdivisionCodes: [], nationalHoliday: true, holidayTypes: ['Public'] },
]);

const { server, port } = await start(0);
const BASE = `http://127.0.0.1:${port}`;
const browser = await chromium.launch();

// Fixed clock: Tue 2026-12-15, 10:00 in Parkland.
const FIXED_NOW = Date.parse('2026-12-15T15:00:00Z');

async function newContext(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'allow', ...opts });
  await ctx.addInitScript(`(() => { const R = Date.now(); const D = Date; const off = ${FIXED_NOW} - R;
    globalThis.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } };
  })();`);
  const nager = { calls: 0 };
  await ctx.route('https://nagerholidays.com/**', (route) => {
    nager.calls++;
    const body = route.request().url().endsWith('/2027') ? V4_2027 : V4_2026;
    route.fulfill({ status: 200, contentType: 'application/json', body, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await ctx.route('https://date.nager.at/**', (route) => route.abort());
  ctx.nager = nager;
  return ctx;
}

function watch(page) {
  const w = { csp: [], errors: [], api: [] };
  page.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy|Refused to/.test(m.text())) w.csp.push(m.text()); });
  page.on('pageerror', (e) => w.errors.push(String(e)));
  page.on('request', (r) => { const u = new URL(r.url()); if (u.origin === BASE && u.pathname.startsWith('/api/')) w.api.push(r.url()); });
  return w;
}

async function noHorizontalScroll(page) {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  assert(sw <= iw, `horizontal scroll: scrollWidth ${sw} > innerWidth ${iw}`);
}

async function axe(page, label) {
  // axe runs in Playwright's isolated world via evaluate, so CSP is not loosened for the page itself.
  await page.evaluate(AXE);
  const r = await page.evaluate(async () => {
    const res = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } });
    return res.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  });
  assert(r.length === 0, `${label} axe violations:\n    ${r.join('\n    ')}`);
}

// Supabase mocks for agents.html: session in localStorage + Auth/REST routes.
async function signIn(ctx, who) {
  const token = who === 'admin' ? ADMIN_TOKEN : USER_TOKEN;
  const user = who === 'admin' ? ADMIN : USER;
  const role = who === 'admin' ? 'super_admin' : 'user';
  const session = { access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(FIXED_NOW / 1000) + 3600, user: { ...user, aud: 'authenticated', role: 'authenticated' } };
  await ctx.addInitScript(`localStorage.setItem('sb-fzozfovntjrplxzcyeps-auth-token', ${JSON.stringify(JSON.stringify(session))});`);
  await ctx.route('https://fzozfovntjrplxzcyeps.supabase.co/**', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/auth/v1/user') return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(session.user) });
    if (url.pathname === '/rest/v1/profiles') {
      const obj = /vnd\.pgrst\.object/.test(req.headers().accept || '');
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(obj ? { role } : [{ role }]) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{}' });
  });
}

// ---------------------------------------------------------------------------
await check('This Week on a phone: scores, reasons, holidays, no sideways scroll, no CSP errors', async () => {
  const ctx = await newContext();
  const page = await ctx.newPage();
  const w = watch(page);
  await page.goto(`${BASE}/studio.html`);
  await page.waitForSelector('#days article');
  const cards = await page.$$eval('#days article', (els) => els.map((e) => ({
    title: e.querySelector('h3').textContent, score: e.querySelector('.score-num').textContent,
    label: e.querySelector('.label').textContent, reasons: e.querySelectorAll('.reasons li').length, angle: e.querySelector('.angle').textContent,
  })));
  assert(cards.length >= 8, `expected 8 cart days in 4 weeks, got ${cards.length}`);
  assert(cards[0].title.startsWith('Wednesday, Dec 16'), `first card ${cards[0].title}`);
  const market = cards.find((c) => c.title.startsWith('Sunday, Dec 20'));
  assert(market && market.score === '65' && market.label === 'Good day', `market Sunday ${JSON.stringify(market)}`);
  assert(cards.every((c) => c.reasons >= 2 && /Post idea/.test(c.angle)), 'every card has reasons and an idea');
  const holidays = await page.$$eval('#holidays li', (els) => els.map((e) => e.textContent));
  assert(holidays.some((t) => /Christmas Day/.test(t)) && holidays.some((t) => /Martin Luther King/.test(t)), `holidays ${holidays}`);
  assert(holidays.some((t) => /Martin Luther King.*Long weekend Sunday/.test(t)), 'MLK flagged as long weekend');
  const status = await page.textContent('#data-status');
  assert(/Nager\.Date v4/.test(status), `status: ${status}`);
  const tabbar = await page.$eval('.tabs', (n) => { const r = n.getBoundingClientRect(); return { bottom: Math.round(r.bottom), pos: getComputedStyle(n).position }; });
  assert(tabbar.pos === 'fixed' && tabbar.bottom === 844, `bottom tab bar ${JSON.stringify(tabbar)}`);
  const small = await page.$$eval('.tabs a, .site-footer a, button:not([hidden])', (els) => els.filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim(), h: r.height, w: r.width }; }).filter((x) => x.h < 44 || x.w < 44));
  assert(small.length === 0, `tap targets under 44px: ${JSON.stringify(small)}`);
  await noHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/studio-phone.png`, fullPage: true });
  assert(w.csp.length === 0, `CSP: ${w.csp}`);
  assert(w.errors.length === 0, `errors: ${w.errors}`);
  assert(w.api.length === 0, 'This Week makes no /api calls');
  await axe(page, 'studio.html');
  await ctx.close();
});

await check('Footer links to How it works and Resources work on a phone', async () => {
  const ctx = await newContext();
  const page = await ctx.newPage();
  const w = watch(page);
  await page.goto(`${BASE}/studio.html`);
  const links = await page.$$eval('footer a', (els) => els.map((a) => [a.textContent.trim(), a.getAttribute('href')]));
  assert(JSON.stringify(links).includes('["How it works","/how-it-works.html"]') && JSON.stringify(links).includes('["Resources","/resources.html"]'), JSON.stringify(links));
  await page.click('footer >> text=How it works');
  await page.waitForURL('**/how-it-works.html');
  assert((await page.textContent('h1')).includes('Your social team, explained.'));
  await noHorizontalScroll(page);
  await axe(page, 'how-it-works.html');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/how-it-works-phone.png`, fullPage: true });
  await page.click('footer >> text=Resources');
  await page.waitForURL('**/resources.html');
  assert((await page.textContent('h1')).includes('Handy links'));
  await noHorizontalScroll(page);
  await axe(page, 'resources.html');
  assert(w.csp.length === 0 && w.errors.length === 0, `${w.csp} ${w.errors}`);
  await ctx.close();
});

await check('Content Calendar renders posts with anchors and filters', async () => {
  const ctx = await newContext();
  const page = await ctx.newPage();
  const w = watch(page);
  await page.goto(`${BASE}/calendar.html`);
  await page.waitForSelector('.week');
  const posts = await page.$$eval('.post', (e) => e.length);
  assert(posts >= 8, `posts ${posts}`);
  const dec20 = await page.$$eval('.cal-day', (els) => els.map((e) => e.textContent).find((t) => /Dec 20/.test(t)));
  assert(/Cart day/.test(dec20) && /Farmers' Market/.test(dec20), dec20);
  const xmas = await page.$$eval('.cal-day', (els) => els.map((e) => e.textContent).find((t) => /Dec 25/.test(t)));
  assert(/Holiday: Christmas Day/.test(xmas), xmas);
  await page.selectOption('#f-pillar', 'Craft');
  const craft = await page.$$eval('.post .tag:first-of-type', (els) => els.map((e) => e.textContent));
  assert(craft.length > 0 && craft.every((t) => t === 'Craft'), `filter: ${craft}`);
  await noHorizontalScroll(page);
  await axe(page, 'calendar.html');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/calendar-phone.png`, fullPage: true });
  assert(w.csp.length === 0 && w.errors.length === 0, `${w.csp} ${w.errors}`);
  await ctx.close();
});

await check('Manifest is installable (name, start_url, standalone, 192 and 512 icons)', async () => {
  const ctx = await newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/studio.html`);
  const href = await page.getAttribute('link[rel=manifest]', 'href');
  const res = await page.request.get(`${BASE}${href}`);
  assert(/application\/manifest\+json/.test(res.headers()['content-type']), 'manifest content type');
  const m = await res.json();
  assert(m.name && m.short_name && m.start_url && m.display === 'standalone' && m.theme_color === '#4730EF' && m.background_color === '#FFFFFF', JSON.stringify(m));
  assert(m.prefer_related_applications !== true);
  for (const size of ['192x192', '512x512']) {
    const icon = m.icons.find((i) => i.sizes === size);
    assert(icon, `icon ${size}`);
    const ir = await page.request.get(`${BASE}${icon.src}`);
    assert(ir.ok() && ir.headers()['content-type'] === 'image/png', `icon ${size} served`);
  }
  for (const p of ['studio.html', 'calendar.html', 'how-it-works.html', 'resources.html', 'offline.html', 'agents.html']) {
    const html = await (await page.request.get(`${BASE}/${p}`)).text();
    assert(html.includes('rel="manifest"') && html.includes('apple-touch-icon'), `${p} links the manifest`);
  }
  await ctx.close();
});

await check('Offline: service worker serves This Week and the calendar, others fall back to offline.html, /api never cached', async () => {
  const ctx = await newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/studio.html`);
  await page.waitForSelector('#days article');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.waitForSelector('#days article');
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('#days article');
  const n = await page.$$eval('#days article', (e) => e.length);
  assert(n >= 8, `offline cards ${n}`);
  const status = await page.textContent('#data-status');
  assert(/saved/.test(status), `offline status says saved data: ${status}`);
  await page.goto(`${BASE}/calendar.html`);
  await page.waitForSelector('.post');
  await page.goto(`${BASE}/agents.html`);
  assert((await page.textContent('h1')).includes('No signal at the cart'), 'agents.html offline -> offline page');
  await page.goto(`${BASE}/not-cached-anywhere.html`);
  assert((await page.textContent('h1')).includes('No signal at the cart'), 'uncached page -> offline page');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/offline-phone.png`, fullPage: true });
  const keys = await page.evaluate(async () => {
    const out = [];
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) out.push(new URL(r.url).pathname);
    return out;
  });
  assert(keys.includes('/offline.html') && keys.includes('/studio.html'), 'shell cached');
  assert(!keys.some((k) => k.startsWith('/api/') || k === '/agents.html' || k === '/login.html'), `private paths cached: ${keys}`);
  await ctx.close();
});

await check('Agents guest demo: signed out sees the real team, sample chat, Approve saves nothing', async () => {
  const ctx = await newContext();
  const page = await ctx.newPage();
  const w = watch(page);
  await page.goto(`${BASE}/agents.html`);
  await page.waitForSelector('#guest-note:not([hidden])');
  await page.waitForSelector('.agent-btn');
  assert(page.url().endsWith('/agents.html'), `stayed on agents.html, got ${page.url()}`);
  assert((await page.$$('.agent-btn')).length === 17, 'all 17 agents');
  assert(await page.isHidden('#console-who'), 'no signed-in line');
  await page.click('.agent-btn[data-agent="copywriter"]');
  await page.fill('#prompt', 'Write a caption for Sunday');
  await page.click('#send');
  await page.waitForSelector('#proposal:not([hidden])');
  assert((await page.textContent('#chat')).includes('Demo reply:'), 'sample reply');
  await page.click('#approve');
  await page.waitForSelector('#result:not([hidden])');
  assert(/nothing was saved/.test(await page.textContent('#result')), 'demo result');
  const s = await (await page.request.get(`${BASE}/__test/state`)).json();
  assert(s.commits.length === 0, 'no commits');
  const hits = w.api.map((u) => new URL(u).pathname);
  assert(hits.length === 1 && hits[0] === '/api/agents-public', `only the public list is called: ${hits}`);
  for (const path of ['/api/agents', '/api/agent-chat', '/api/approve']) {
    const status = await page.evaluate(async (p) => (await fetch(p, { method: p === '/api/agents' ? 'GET' : 'POST', body: p === '/api/agents' ? undefined : '{}' })).status, path);
    assert(status === 401, `${path} still needs sign-in, got ${status}`);
  }
  await axe(page, 'agents guest demo');
  await noHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agents-guest-phone.png`, fullPage: true });
  await ctx.close();
});

await check('Agents gate: non-admin sees "You don\'t have access", no /api calls', async () => {
  const ctx = await newContext();
  await signIn(ctx, 'user');
  const page = await ctx.newPage();
  const w = watch(page);
  await page.goto(`${BASE}/agents.html`);
  await page.waitForSelector('#no-access:not([hidden])');
  assert(await page.isHidden('#console'), 'console hidden');
  assert(w.api.length === 0, `api calls: ${w.api}`);
  const direct = await page.evaluate(async (t) => (await fetch('/api/agents', { headers: { Authorization: `Bearer ${t}` } })).status, USER_TOKEN);
  assert(direct === 403, `server says 403 to a normal user, got ${direct}`);
  await ctx.close();
});

await check('Agent Console: lists all 17 agents with name, model, personality and knowledge', async () => {
  const ctx = await newContext();
  await signIn(ctx, 'admin');
  const page = await ctx.newPage();
  const w = watch(page);
  await page.goto(`${BASE}/agents.html`);
  await page.waitForSelector('.agent-btn');
  const list = await page.$$eval('.agent-btn .who', (els) => els.map((e) => e.textContent));
  assert(list.length === 17, `agents ${list.length}`);
  for (const n of ['Maya', 'Cami', 'Theo', 'Isla', 'Sable', 'Juno', 'Luz', 'Wren', 'Rio', 'Nico', 'Quinn', 'Atlas', 'Kai', 'Vera', 'Hugo', 'Remy', 'Sol']) {
    assert(list.some((t) => t.startsWith(n)), `missing ${n}`);
  }
  await page.click('.agent-btn[data-agent="community-manager"]');
  assert((await page.textContent('#agent-model')).includes('haiku (claude-haiku-5-5)'));
  assert((await page.textContent('#agent-personality')).includes('Quick, kind, and chatty'));
  const k = await page.$$eval('#agent-knowledge li', (els) => els.map((e) => e.textContent));
  assert(k.includes('knowledge/community-manager/docs/faq.md'), `knowledge ${k}`);
  await noHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agents-phone.png`, fullPage: true });
  assert(w.csp.length === 0 && w.errors.length === 0, `${w.csp} ${w.errors}`);
  await ctx.close();
});

await check('Approve flow: chat, diff, Approve commits once to mocked GitHub, button disabled while pending', async () => {
  const ctx = await newContext();
  await signIn(ctx, 'admin');
  const page = await ctx.newPage();
  const w = watch(page);
  const events = JSON.parse(readFileSync(new URL('../../public/content/events.json', import.meta.url), 'utf8'));
  const next = [...events, { date: '2027-01-24', name: "Parkland Farmers' Market", points: 15 }];
  const newContent = JSON.stringify(next, null, 2) + '\n';
  state.nextReply = {
    message: 'Added the Jan 24 market Sunday. Want me to add the rest once you confirm the dates?',
    summary: 'Add Jan 24 Farmers Market Sunday',
    files: [
      { path: 'public/content/events.json', content: newContent, reason: 'Jan 24 is a market Sunday (+15).' },
      { path: 'netlify/functions/_lib/require-super-admin.mjs', content: 'export {}', reason: 'should be blocked' },
    ],
  };
  await page.goto(`${BASE}/agents.html`);
  await page.waitForSelector('.agent-btn');
  await page.click('.agent-btn[data-agent="content-coordinator"]');
  await page.fill('#prompt', 'Add the Jan 24 market to events');
  const approveCalls = [];
  page.on('request', (r) => { if (r.url().endsWith('/api/approve')) approveCalls.push(JSON.parse(r.postData())); });
  await page.click('#send');
  await page.waitForSelector('#proposal:not([hidden])');
  const chat = await page.textContent('#chat');
  assert(chat.includes('Added the Jan 24 market Sunday'), chat);
  const added = await page.$$eval('.diff .add', (els) => els.map((e) => e.textContent));
  assert(added.some((t) => t.includes('2027-01-24')), `diff adds: ${added}`);
  assert((await page.textContent('#proposal-files')).includes('Not included: This file is off limits for agents'), 'blocked file shown');
  const label = await page.textContent('#approve');
  assert(label === 'Approve and commit 1 file', label);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/approve-diff-phone.png`, fullPage: true });
  await page.click('#approve');
  assert(await page.isDisabled('#approve'), 'Approve disabled while pending');
  assert((await page.textContent('#approve')) === 'Committing...');
  await page.waitForSelector('#result:not([hidden])');
  const result = await page.textContent('#result');
  assert(/Committed, redeploying/.test(result) && /View commit for public\/content\/events\.json/.test(result), result);
  const s = await (await page.request.get(`${BASE}/__test/state`)).json();
  assert(s.commits.length === 1, `commits ${s.commits.length}`);
  assert(s.commits[0].path === 'public/content/events.json' && s.commits[0].branch === 'main' && s.commits[0].content === newContent, JSON.stringify(s.commits[0]).slice(0, 200));
  assert(/^Agent Console: Add Jan 24 Farmers Market Sunday/.test(s.commits[0].message));
  assert(approveCalls.length === 1 && approveCalls[0].files.length === 1, 'one approve call, blocked file not sent');
  assert(s.claudeCalls.at(-1).model === 'claude-sonnet-5-5' && s.claudeCalls.at(-1).max_tokens <= 4096, JSON.stringify(s.claudeCalls.at(-1)));
  assert(w.csp.length === 0 && w.errors.length === 0, `${w.csp} ${w.errors}`);
  await axe(page, 'agents.html (console with diff)');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/approve-done-phone.png`, fullPage: true });

  // Same proposal again: the file changed on main since, so its sha is stale -> 409.
  state.nextReply = { message: 'Updated.', summary: 'Tweak points', files: [{ path: 'public/content/events.json', content: newContent.replace('"points": 15\n  }\n]', '"points": 12\n  }\n]'), reason: 'tweak' }] };
  await page.fill('#prompt', 'Make it 12 points');
  await page.click('#send');
  await page.waitForSelector('#approve:not([disabled])');
  // Someone else commits first:
  const f = state.files.get('public/content/events.json');
  state.files.set('public/content/events.json', { content: f.content + ' ', sha: 'f'.repeat(40) });
  await page.click('#approve');
  await page.waitForSelector('#result.is-error:not([hidden])');
  assert(/changed since the agent proposed it/.test(await page.textContent('#result')));
  assert(await page.isDisabled('#approve'), 'no blind retry after a conflict');
  await page.click('#discard');
  assert(await page.isHidden('#proposal'), 'discard hides the proposal');
  await ctx.close();
});

await check('Agent Console on desktop (1280px) has no sideways scroll', async () => {
  const ctx = await newContext({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  await signIn(ctx, 'admin');
  const page = await ctx.newPage();
  await page.goto(`${BASE}/agents.html`);
  await page.waitForSelector('.agent-btn');
  await page.click('.agent-btn[data-agent="orchestrator"]');
  await noHorizontalScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agents-desktop.png` });
  const page2 = await ctx.newPage();
  await page2.goto(`${BASE}/studio.html`);
  await page2.waitForSelector('#days article');
  await noHorizontalScroll(page2);
  if (SHOTS) await page2.screenshot({ path: `${SHOTS}/studio-desktop.png`, fullPage: true });
  await ctx.close();
});

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n# browser checks ${results.length}\n# pass ${results.length - failed.length}\n# fail ${failed.length}`);
process.exit(failed.length ? 1 : 0);
