# Netlify config notes

## Sources
- https://docs.netlify.com/configure-builds/file-based-configuration/ (retrieved 2026-12-10)
- https://docs.netlify.com/environment-variables/overview/ (retrieved 2026-12-10)
- https://docs.netlify.com/functions/overview/ (retrieved 2026-12-10)

## Notes
netlify.toml sets the publish directory, functions directory, and redirects. Environment variables are set in the Netlify UI; secret ones should be marked as containing secret values. Functions live in netlify/functions by default.
