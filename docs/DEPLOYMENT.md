# Deployment

## Build-time environment

Set only public frontend values:

- `VITE_API_URL=https://nairaflow-python-backend-2.onrender.com` (origin only)
- `VITE_GOOGLE_CLIENT_ID=<OAuth web client ID>` (optional)
- `VITE_APP_ENV=production`

Do not set provider API keys, OAuth client secrets, passwords or backend credentials in frontend environment variables. `VITE_API_URL` must not include `/api/v1`; the app appends it. An invalid production API URL produces a visible configuration notice on API-dependent pages and never falls back to localhost.

## Backend configuration

Configure the backend with:

- `CORS_ALLOWED_ORIGINS` containing exactly `https://nairaflow-web.onrender.com`.
- `FRONTEND_URL=https://nairaflow-web.onrender.com` for password-reset links.
- `GOOGLE_CLIENT_ID` equal to `VITE_GOOGLE_CLIENT_ID`.
- Google authorised JavaScript origins for `http://localhost:3000` (development) and `https://nairaflow-web.onrender.com` (production).

Production password-reset email also requires the backend's verified Brevo sender settings. Never expose those values to the browser. Confirm `/healthz/` and `/readyz/` before live integration testing; the API currently depends on backend/provider configuration that may not be enabled.

## Static hosting

- **Render static site:** publish `dist`; add a rewrite from `/*` to `/index.html` with status `200` for client-side routes. Add the build-time variables above.
- **Vercel:** `vercel.json` contains the SPA rewrite and response headers.
- **Netlify:** `public/_redirects` supplies the SPA fallback. Publish `dist`.

The build disables source maps. Vite emits fingerprinted files in `dist/assets`; Vercel gives these long-lived immutable cache headers. The root document remains revalidated.

## Cold starts and health

The client has bounded request timeouts and GET retry handling. The shell's maintenance action checks `/readyz/` outside `/api/v1` and only refetches active data when the backend is ready. A Render free-tier service may take time to wake; keep the screen's retry path available and do not claim a financial action succeeded until a backend response confirms its state.

## Security headers

`vercel.json` sets a restrictive Content Security Policy for the API origin and Google Identity Services, plus `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and `Permissions-Policy`. Apply equivalent headers at other hosting providers and verify the actual built app against the deployed Google sign-in flow before tightening CSP further.
