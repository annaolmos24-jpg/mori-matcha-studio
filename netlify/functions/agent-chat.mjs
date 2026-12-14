// POST /api/agent-chat
// Stub: proves the super_admin guard is wired. The Claude call comes later
// (see docs/research-agent-console.md). Nothing here touches ANTHROPIC_API_KEY.
import { requireSuperAdmin, json } from './_lib/require-super-admin.mjs';

export default async (req) => {
  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' }, { Allow: 'POST' });
  }

  const access = await requireSuperAdmin(req);
  if (!access.ok) return access.response;

  return json(501, { error: 'Not built yet' });
};

export const config = { path: '/api/agent-chat', method: 'POST' };
