# Vendored libraries

Served from our own origin so the Content Security Policy can stay `script-src 'self'` (no CDN).

| File | Package | Version | Source | SHA-256 of upstream file |
|---|---|---|---|---|
| supabase.js | @supabase/supabase-js | 2.120.0 | `dist/umd/supabase.js` from `npm pack @supabase/supabase-js@2.120.0` (registry.npmjs.org), fetched 2026-12-14 | `41d8bb734a812c41b876a55beb410fe817b5f3910effa2c0cae5199efdd1e474` |

License: MIT, see `supabase-js.LICENSE`.

The file is unmodified. Keep this version in step with `@supabase/supabase-js` in `package.json` (used by the Netlify Functions).

## Update
```sh
npm pack @supabase/supabase-js@<version>
tar -xzf supabase-supabase-js-<version>.tgz
cp package/dist/umd/supabase.js public/js/vendor/supabase.js
sha256sum public/js/vendor/supabase.js   # record it in the table above
```
