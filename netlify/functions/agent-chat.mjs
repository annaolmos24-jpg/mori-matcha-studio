// POST /api/agent-chat
// Body: { agent: "<name>", messages: [{ role: "user"|"assistant", content }] }
// 1. super_admin guard (before anything else)  2. rate limit  3. validate
// 4. Claude Messages API with the agent's own model, instructions, skills and
//    knowledge as the system prompt  5. proposed files come back with the
//    current file from GitHub (old content + sha) so the page can show a diff.
// Secrets: ANTHROPIC_API_KEY and GITHUB_TOKEN from Netlify env only. Never logged.
import { requireSuperAdmin, json } from './_lib/require-super-admin.mjs';
import { findAgent, resolveModel, systemPrompt } from './_lib/agents.mjs';
import { createMessage, parseReply, AnthropicError } from './_lib/anthropic.mjs';
import { getFile } from './_lib/github.mjs';
import { checkPath, checkContent, LIMITS } from './_lib/path-policy.mjs';
import { rateLimit } from './_lib/rate-limit.mjs';

export const CHAT_LIMITS = Object.freeze({
  maxBodyBytes: 64_000,
  maxMessageChars: 8_000,
  maxHistory: 12,
  maxHistoryChars: 40_000,
  maxTokens: 4_096,
  perHour: 30,
});

async function readJson(req, maxBytes) {
  const text = await req.text();
  if (Buffer.byteLength(text, 'utf8') > maxBytes) return { error: 'Request is too big' };
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { error: 'Request must be JSON' };
  }
}

export function cleanMessages(raw) {
  if (!Array.isArray(raw) || !raw.length) return { error: 'Send at least one message' };
  const msgs = [];
  for (const m of raw.slice(-CHAT_LIMITS.maxHistory)) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') {
      return { error: 'Messages must have a role and text' };
    }
    const content = m.content.trim();
    if (!content) continue;
    if (m.role === 'user' && content.length > CHAT_LIMITS.maxMessageChars) {
      return { error: `Messages are limited to ${CHAT_LIMITS.maxMessageChars} characters` };
    }
    msgs.push({ role: m.role, content: content.slice(0, CHAT_LIMITS.maxMessageChars * 2) });
  }
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return { error: 'The last message must be from you' };
  let total = msgs.reduce((n, m) => n + m.content.length, 0);
  while (total > CHAT_LIMITS.maxHistoryChars && msgs.length > 1) {
    total -= msgs.shift().content.length;
    while (msgs.length && msgs[0].role !== 'user') total -= msgs.shift().content.length;
  }
  if (!msgs.length) return { error: 'Message is too long' };
  return { messages: msgs };
}

function parklandToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
}

export function createHandler(deps = {}) {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetch ?? fetch;
  return async (req) => {
    if (req.method !== 'POST') return json(405, { error: 'Method not allowed' }, { Allow: 'POST' });

    const access = await requireSuperAdmin(req, deps.guard);
    if (!access.ok) return access.response;

    const limited = rateLimit(`chat:${access.user.id}`, { limit: CHAT_LIMITS.perHour, windowMs: 3_600_000 });
    if (!limited.ok) {
      return json(429, { error: 'That is a lot of chatting for one hour. Take a break and try again soon.' }, { 'Retry-After': String(limited.retryAfter) });
    }

    const body = await readJson(req, CHAT_LIMITS.maxBodyBytes);
    if (body.error) return json(400, { error: body.error });
    const agent = findAgent(body.value?.agent, deps.manifest);
    if (!agent) return json(400, { error: 'Unknown agent' });
    const cleaned = cleanMessages(body.value?.messages);
    if (cleaned.error) return json(400, { error: cleaned.error });

    const apiKey = env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return json(503, { error: 'Agent chat is not set up yet. Add ANTHROPIC_API_KEY in Netlify (Site configuration > Environment variables, marked "Contains secret values"), then trigger a new deploy.' });
    }

    let reply;
    try {
      const msg = await createMessage({
        apiKey,
        model: resolveModel(agent.model),
        system: systemPrompt(agent, { today: parklandToday(deps.now), data: deps.manifest }),
        messages: cleaned.messages,
        maxTokens: CHAT_LIMITS.maxTokens,
        fetchImpl,
      });
      reply = parseReply(msg);
    } catch (err) {
      if (err instanceof AnthropicError) return json(err.status, { error: err.message });
      console.error('agent-chat: unexpected error calling Claude');
      return json(502, { error: 'Something went wrong talking to the agent.' });
    }

    const ghToken = env.GITHUB_TOKEN;
    const files = [];
    const seen = new Set();
    for (const f of reply.files.slice(0, LIMITS.maxFiles + 5)) {
      const path = typeof f?.path === 'string' ? f.path.trim().replace(/^\.\//, '') : '';
      const newContent = typeof f?.content === 'string' ? f.content : '';
      const item = { path, reason: String(f?.reason || '').slice(0, 300), newContent, oldContent: null, baseSha: null, isNew: false, allowed: true, blockedReason: null };
      const why =
        (seen.has(path) && 'The agent proposed this file twice') ||
        (files.filter((x) => x.allowed).length >= LIMITS.maxFiles && `Only ${LIMITS.maxFiles} files per change`) ||
        checkPath(path) ||
        checkContent(path, newContent);
      seen.add(path);
      if (why) {
        item.allowed = false;
        item.blockedReason = why;
      } else if (ghToken) {
        try {
          const current = await getFile(path, { token: ghToken, fetchImpl });
          if (current.exists) {
            item.oldContent = current.content;
            item.baseSha = current.sha;
          } else {
            item.isNew = true;
          }
        } catch {
          item.allowed = false;
          item.blockedReason = 'Could not read the current file from GitHub';
        }
      } else {
        item.allowed = false;
        item.blockedReason = 'GITHUB_TOKEN is not set in Netlify, so this change cannot be reviewed or approved yet';
      }
      files.push(item);
    }

    return json(200, {
      agent: agent.name,
      reply: reply.message,
      summary: reply.summary.slice(0, 200),
      truncated: !!reply.truncated,
      proposal: files.length ? { files } : null,
    });
  };
}

export default createHandler();

export const config = { path: '/api/agent-chat', method: 'POST' };
