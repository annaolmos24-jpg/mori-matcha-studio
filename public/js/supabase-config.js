// Supabase settings for the browser.
//
// These two values are PUBLIC by design. Row level security in the database,
// not secrecy of this key, is what protects the data. Copy them from
// Supabase Dashboard > Project Settings > API Keys (publishable key, starts
// with sb_publishable_) and Data API (project URL).
//
// NEVER put the secret key (sb_secret_...) or the legacy service_role key in
// this file or anywhere under public/. Those bypass row level security.
window.MORI_SUPABASE = {
  url: 'https://fzozfovntjrplxzcyeps.supabase.co',
  publishableKey: 'sb_publishable_eHcM-Zm2WPcFPoEjdOS-8w_qA7xBJk0',
};
