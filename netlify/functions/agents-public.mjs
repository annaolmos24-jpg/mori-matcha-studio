// GET /api/agents-public: the team list for the guest demo on the Agents page.
// No sign-in needed. Same safe fields as /api/agents (name, model,
// personality, skills, knowledge file names). Never prompts or file contents.
// Chat and Approve stay super_admin only in agent-chat.mjs and approve.mjs.
import { json } from './_lib/require-super-admin.mjs';
import { listAgents } from './_lib/agents.mjs';

export function createHandler(deps = {}) {
  return async (req) => {
    if (req.method !== 'GET') return json(405, { error: 'Method not allowed' }, { Allow: 'GET' });
    return json(200, { agents: listAgents(deps.manifest) }, { 'Cache-Control': 'public, max-age=300' });
  };
}

export default createHandler();

export const config = { path: '/api/agents-public', method: 'GET' };
