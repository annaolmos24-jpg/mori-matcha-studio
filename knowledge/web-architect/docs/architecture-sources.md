# Platform docs for the app

## Sources
- https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps (retrieved 2026-12-10)
- https://docs.netlify.com/functions/overview/ (retrieved 2026-12-10)
- https://docs.claude.com/en/api/messages (retrieved 2026-12-10)
- https://docs.github.com/en/rest/repos/contents (retrieved 2026-12-10)

## Notes
PWAs need a manifest, a service worker, and HTTPS. Netlify Functions run server code with access to secret env vars. The Claude Messages API is called only from functions. The GitHub Contents API (PUT /repos/{owner}/{repo}/contents/{path}) creates commits.
