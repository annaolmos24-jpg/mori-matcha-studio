// Guard every sensitive function
async function requireSuperAdmin(supabase, accessToken) {
  const { data: { user } } = await supabase.auth.getUser(accessToken);
  if (!user) throw new Error('401');
  const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (data?.role !== 'super_admin') throw new Error('403');
  return user;
}
module.exports = { requireSuperAdmin };
