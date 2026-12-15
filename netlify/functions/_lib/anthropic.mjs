// Calls the Claude Messages API with plain fetch. The key is passed in by the
// function (process.env.ANTHROPIC_API_KEY) and never logged or returned.
const URL_MESSAGES = 'https://api.anthropic.com/v1/messages';

export const REPLY_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    message: { type: 'string' },
    summary: { type: 'string' },
    files: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          content: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['path', 'content', 'reason'],
        additionalProperties: false,
      },
    },
  },
  required: ['message', 'summary', 'files'],
  additionalProperties: false,
});

export class AnthropicError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function createMessage({ apiKey, model, system, messages, maxTokens, fetchImpl = fetch, timeoutMs = 50_000 }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetchImpl(URL_MESSAGES, {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        system,
        messages,
        output_config: { format: { type: 'json_schema', schema: REPLY_SCHEMA } },
      }),
      signal: ctrl.signal,
    });
  } catch (err) {
    throw new AnthropicError(504, err?.name === 'AbortError' ? 'The agent took too long to answer. Try a shorter request.' : 'Could not reach Claude. Try again.');
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    let type = '';
    try {
      type = (await res.json())?.error?.type || '';
    } catch {
      /* ignore */
    }
    if (res.status === 401 || res.status === 403) throw new AnthropicError(502, 'Claude rejected the API key. Check ANTHROPIC_API_KEY in Netlify.');
    if (res.status === 429) throw new AnthropicError(429, 'Claude rate or spend limit reached. Try again later.');
    if (res.status === 529 || res.status >= 500) throw new AnthropicError(503, 'Claude is busy right now. Try again in a minute.');
    throw new AnthropicError(502, `Claude could not handle that request (${res.status}${type ? `, ${type}` : ''}).`);
  }
  return res.json();
}

/** Turns an API response into { message, summary, files, truncated, refused }. */
export function parseReply(msg) {
  const text = (msg?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  if (msg?.stop_reason === 'refusal') {
    return { message: "This agent couldn't help with that one. Try asking a different way.", summary: '', files: [], refused: true };
  }
  const candidates = [text, text.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '')];
  for (const c of candidates) {
    try {
      const v = JSON.parse(c);
      if (v && typeof v.message === 'string') {
        return {
          message: v.message,
          summary: typeof v.summary === 'string' ? v.summary : '',
          files: Array.isArray(v.files) ? v.files : [],
          truncated: msg.stop_reason === 'max_tokens',
        };
      }
    } catch {
      /* try the next shape */
    }
  }
  if (msg?.stop_reason === 'max_tokens') {
    return { message: 'The reply was cut off before it finished. Ask for a smaller change.', summary: '', files: [], truncated: true };
  }
  return { message: text || 'The agent sent an empty reply.', summary: '', files: [] };
}
