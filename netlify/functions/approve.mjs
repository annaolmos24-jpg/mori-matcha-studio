// POST /api/approve
// Stub: proves the super_admin guard is wired. The GitHub commit comes later
// (see docs/research-agent-console.md). Nothing here touches GITHUB_TOKEN.
import { requireSuperAdmin, json } from './_lib/require-super-admin.mjs';

export default async (req) => {
  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' }, { Allow: 'POST' });
  }

  const access = await requireSuperAdmin(req);
  if (!access.ok) return access.response;

  return json(501, { error: 'Not built yet' });
};

export const config = { path: '/api/approve', method: 'POST' };
