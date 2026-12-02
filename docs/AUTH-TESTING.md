# Testing authentication locally (Part 4)

## Setup
1. Copy `.env.example` to `.env`. Keep `VITE_API_URL=http://localhost:3000`; the Vite dev server proxies `/api` to `DEV_API_TARGET`, keeping browser requests same-origin.
2. `DEV_API_TARGET` defaults to the hosted backend. Set it to `http://localhost:8000` when running Django locally.
3. Optional Google: set `VITE_GOOGLE_CLIENT_ID` and add `http://localhost:3000` under "Authorised JavaScript origins" in Google Cloud Console. Without it the Google button is hidden.
4. If calling the backend directly instead of through the Vite proxy, the backend must allow `http://localhost:3000` in CORS. Backend CSRF settings may also need that origin for unsafe requests.
5. `npm run dev`.

## Endpoints used (all under `/api/v1/`)
`auth/login/`, `auth/register/`, `auth/refresh/`, `auth/logout/`, `auth/google/`, `auth/me/`, `auth/password-reset/`, `auth/password-reset/confirm/`. There is no email verification.
Paths, request bodies and error codes marked "assumed" live in `src/lib/api/endpoints.js` / `src/lib/api/auth.js` / `src/lib/errorMessages.js`. If the backend differs, change them there only.

## Manual script
| # | Do this | Expect |
|---|---------|--------|
| 1 | Open `/dashboard` signed out | Redirect to `/login?next=%2Fdashboard` |
| 2 | Sign up (personal), phone `0803 123 4567` | "Check your email" for the entered address; resend button counts down 60s |
| 3 | Reuse the same email | Field error under Email, no "Check your email" screen |
| 4 | (removed) There is no email-verification step: registration signs the user in | Lands on the dashboard |
| 5 | Sign in with email, then with phone | Lands on `/dashboard` (or `?next=`) |
| 6 | Enter a wrong password repeatedly | Safe error text; on 429 the button locks with a countdown |
| 7 | Reload the page while signed in | Brief "Loading your account" splash, then the same page (no login flash) |
| 8 | Stop Django, reload | "Try again" screen (you are NOT logged out); restart Django and press Try again |
| 9 | Forgot password -> link -> new password | Neutral "if an account exists" message; the link (`/reset-password?uid=..&token=..`) loses its query string as soon as it opens; reset succeeds, clears the session, redirects to `/login` and does not sign in. An old or reused link shows "invalid or expired" |
| 10 | Sign in on two tabs, log out in one | Other tab goes to `/login` |
| 11 | Delete the refresh cookie (DevTools) and click around | "Your session has expired" modal; "Sign in again" returns to the same route via `?next=` |
| 12 | As a non-admin open `/admin` | 403 page. As admin: placeholder page. As cashier, ops or support open `/dashboard` | Redirect to `/staff` ("Your tools are not available yet"); compliance goes to `/compliance` |
| 13 | `/login?next=https://evil.com` after signing in | Ignored; goes to role home |

## Automated
`npm run test:run`: guards, silent refresh, logout, session expiry (`src/context/auth.test.jsx`), Login, Signup, verify/forgot/reset, Google (mocked GIS).
