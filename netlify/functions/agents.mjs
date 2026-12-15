// GET /api/agents: the team list for the Agent Console (super_admin only).
// Name, model, personality, skills and knowledge file names. No prompts.
import { requireSuperAdmin, json } from './_lib/require-super-admin.mjs';
import { listAgents } from './_lib/agents.mjs';

export function createHandler(deps = {}) {
  return async (req) => {
    if (req.method !== 'GET') return json(405, { error: 'Method not allowed' }, { Allow: 'GET' });
    const access = await requireSuperAdmin(req, deps.guard);
    if (!access.ok) return access.response;
    return json(200, { agents: listAgents(deps.manifest) });
  };
}

export default createHandler();

export const config = { path: '/api/agents', method: 'GET' };
