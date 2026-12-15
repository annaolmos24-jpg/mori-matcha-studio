# Supabase Auth setup (email + Google) for the Social Studio

Owner: supabase-auth-engineer (Sol). Security and QA checks were run by the orchestrator in one session, not as separate security-engineer and qa-engineer runs; an independent review is still due before sign-in goes live. Date: 2026-12-14.

Follow these steps in order. The site lives at `https://mori-matcha-studio.netlify.app`, and `<project-ref>` is the ID in your Supabase project URL. **Never paste real keys, emails or project refs into a file you commit, except `public/js/supabase-config.js`, which only takes the two public values.** The repo is public.

What the code expects:

| Value | Where it goes | Secret? |
|---|---|---|
| Supabase project URL `https://<project-ref>.supabase.co` | `public/js/supabase-config.js` and Netlify env `SUPABASE_URL` | No |
| Supabase publishable key `sb_publishable_...` | `public/js/supabase-config.js` and Netlify env `SUPABASE_PUBLISHABLE_KEY` | No |
| Supabase secret key `sb_secret_...` (or legacy `service_role`) | **Nowhere.** This build does not need it. | Yes |
| Google Client ID | Supabase > Google provider only | No, but keep it out of the repo |
| Google Client Secret | Supabase > Google provider only | **Yes** |

## A. Supabase project and Auth settings

1. Sign in at https://supabase.com/dashboard and create a project (or open the existing one). Save the database password in your password manager.
2. Go to **Authentication > Sign In / Providers** (the Auth Providers page). **Email** is enabled by default. Leave it on.
3. On the same page, keep **Confirm email** turned on (hosted projects require it by default). New accounts must click the link in their email before they can sign in.
4. If your dashboard shows a **minimum password length** setting, set it to **8** to match the sign-in page.
5. Go to **Authentication > URL Configuration**.
   - **Site URL:** `https://mori-matcha-studio.netlify.app` (it defaults to `http://localhost:3000`, which is wrong for us).
   - **Redirect URLs:** add both:
     - `https://mori-matcha-studio.netlify.app/**`
     - `http://localhost:8888/**` (for `netlify dev`; remove it once you stop testing locally)
   - Click **Save**. Any redirect that is not on this list is ignored and Supabase sends people to the Site URL instead.

## B. Create the profiles table (migration 001)

1. Go to **SQL Editor > New query**.
2. Paste the whole of `supabase/migrations/001_profiles.sql` and click **Run**. It is safe to run again.
3. Check it worked: **Table Editor > profiles** exists, and **Authentication > Policies** shows RLS enabled on `profiles` with one policy, "profiles: read own row".

## C. Google Cloud (OAuth client)

1. Open https://console.cloud.google.com and create a project (for example "Mori Matcha Studio"), or select an existing one.
2. Open the **Google Auth Platform** console (https://console.cloud.google.com/auth/overview). If asked, click **Get started** and enter an app name ("Mori Matcha Studio") and your support email.
3. **Audience:** choose **External**. While the app is in **Testing**, add your own Google account under **Test users**. (Publishing the app later lets anyone with a Google account sign in. They still get role `user` and no access to the Agents page.)
4. **Data Access (Scopes):** click **Add or remove scopes** and make sure these three are listed, then save:
   - `openid` (add it manually)
   - `.../auth/userinfo.email` (added by default)
   - `.../auth/userinfo.profile` (added by default)
   Do not add other scopes. Sensitive scopes trigger a long Google verification.
5. **Branding:** app name "Mori Matcha Studio", support email, and optionally the logo. Without a custom Supabase domain, Google's consent screen says you are signing in to `<project-ref>.supabase.co`. That is expected.
6. **Clients > Create client** (Create OAuth client ID):
   - **Application type:** Web application
   - **Name:** Mori Matcha Studio web
   - **Authorized JavaScript origins:**
     - `https://mori-matcha-studio.netlify.app`
     - `http://localhost:8888` (dev only, remove it in production)
   - **Authorized redirect URIs:** the callback URL shown on the Supabase Google provider page (step D1). It looks like `https://<project-ref>.supabase.co/auth/v1/callback`. Copy it from Supabase instead of typing it.
7. Click **Create** and copy the **Client ID** and **Client Secret** straight into step D. Do not save them in the repo, a note in the repo, or a chat.

## D. Turn on Google in Supabase

1. Supabase **Authentication > Sign In / Providers > Google**. Copy the **Callback URL (for OAuth)** shown there into Google step C6.
2. Turn **Enable Sign in with Google** on.
3. Paste the **Client ID** and **Client Secret** from step C7. Click **Save**.

## E. Netlify and the client config

1. Supabase **Project Settings > API Keys**: copy the **publishable** key (`sb_publishable_...`). **Project Settings > Data API** (or the Connect dialog): copy the project URL `https://<project-ref>.supabase.co`.
2. Netlify **Site configuration > Environment variables > Add a variable**, for all deploy contexts:
   - `SUPABASE_URL` = the project URL
   - `SUPABASE_PUBLISHABLE_KEY` = the publishable key
   These are public values used by the functions in `netlify/functions/` to check who is calling. Do not add them to `netlify.toml` (functions cannot read variables from that file, and it is in the public repo). Do not add the secret key; nothing needs it yet.
3. Edit `public/js/supabase-config.js` and replace the two placeholders with the same URL and publishable key. Have Maya or Kai commit that change. Both values are safe to publish.
4. Trigger a new deploy (Netlify only applies environment variable changes on a new deploy).

## F. Make yourself super_admin

1. Open `https://mori-matcha-studio.netlify.app/login.html`, create an account (email + password) or use **Continue with Google**. For email, click the confirmation link in your inbox.
2. Supabase **SQL Editor > New query**: paste `supabase/manual/promote-super-admin.sql`, replace `you@example.com` with your sign-in email in both places, and click **Run**.
3. The final `select` must show one row with `role = super_admin`. No row means the email is misspelled or the account was not created.
4. Do not save the file with your real email back into the repo.

## G. Check it works

1. **Super admin:** sign in, open `/agents.html`. You see your email and the role badge **super_admin**, plus "Agent Console coming next".
2. **Normal account:** sign in with a second account (one you did not promote). `/agents.html` says **"You don't have access"**. In the browser DevTools Network tab, there are no requests to `/api/`.
3. **Signed out:** sign out, open `/agents.html`. You are sent to `login.html`.
4. **API without a token:** from a terminal,
   `curl -i -X POST https://mori-matcha-studio.netlify.app/api/agent-chat` returns **401** with `{"error":"Sign in required"}`. Same for `/api/approve`.
5. **API as a normal user:** copy a normal user's access token (DevTools > Application > Local Storage > the `sb-<project-ref>-auth-token` entry, field `access_token`) and call
   `curl -i -X POST -H "Authorization: Bearer <token>" https://mori-matcha-studio.netlify.app/api/agent-chat` and expect **403**. With your super_admin token, expect **501** `{"error":"Not built yet"}` (the guard let you through; the chat itself is not built yet).
6. **Role cannot be changed by users:** as a normal user, in the DevTools console on the site, run
   `await supabase.createClient(MORI_SUPABASE.url, MORI_SUPABASE.publishableKey).from('profiles').update({ role: 'super_admin' }).eq('id', '<your user id>')`
   It must return a permission error (`42501`) and the role stays `user`.
7. **Password reset:** on the login page click **Forgot your password?**, enter your email, open the link. You land on "Choose a new password". Save it and sign in with the new password.

## How it fits together

- **Database:** `profiles` row per user, created by a trigger with role `user`. RLS lets a user read only their own row. Clients have no insert, update or delete privilege on the table at all, so nobody can change a role or insert a super_admin row through the API. `public.is_super_admin()` is ready for the `sales_days` policies.
- **Browser:** `public/js/auth.js` uses the official supabase-js browser build (vendored in `public/js/vendor/`, version in its README). It uses the implicit flow, the default for client-only apps: tokens come back in the URL fragment and the client stores the session, so no server callback route is needed. Page gating is UX only.
- **Server:** `netlify/functions/_lib/require-super-admin.mjs` verifies the access token with Supabase Auth, then reads the role as that user (RLS applies). `agent-chat` and `approve` run it before anything else and return 401 or 403.
- **Headers:** `public/_headers` sets a CSP with `script-src 'self'` and `connect-src 'self' https://*.supabase.co`. Netlify-engineer (Remy) owns it from here.

## Sources

- Supabase, Password-based Auth: https://supabase.com/docs/guides/auth/passwords (retrieved 2026-12-14)
- Supabase, Login with Google: https://supabase.com/docs/guides/auth/social-sign-in/auth-google (retrieved 2026-12-14)
- Supabase, Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security (retrieved 2026-12-10, team knowledge)
- Netlify, Environment variables overview: https://docs.netlify.com/build/environment-variables/overview/ (retrieved 2026-12-11, team knowledge)

Not from the guides above (Sol's notes, please double check in the dashboard): the minimum password length setting (A4), the exact dashboard menu names, which can move, and the email sending limits in open question 2.

## Decisions (2026-12-14, Oriana)

1. **Supabase project:** Mori Matcha has its own project, `mori-matcha-studio` (us-east-1, free plan), separate from the project that hosts other apps. Migration 001 is applied there. Its URL and publishable key are in `public/js/supabase-config.js`.
2. **Email sending:** use Supabase's built-in sender while Oriana is the only user. Set up custom SMTP (Authentication > Emails) **before** inviting anyone else.
3. **Google audience:** keep the Google app in **Testing**, with Oriana's Google account as the only test user. Do not publish it.
4. **New sign-ups:** once Oriana's account exists and is promoted to super_admin (step F), turn off **Allow new users to sign up** (Authentication > Sign In / Providers). To add someone later, turn it back on briefly or invite them from Authentication > Users.
5. **Netlify site name:** the site is `mori-matcha-studio`, at `https://mori-matcha-studio.netlify.app` (renamed from `morimatchaagents` on 2026-12-15). This is the URL used for the Site URL, Redirect URLs and Google origins above.

## Still open

1. **Custom auth domain** (paid Supabase add-on) so Google's consent screen shows the brand: not needed while Google stays in Testing.
