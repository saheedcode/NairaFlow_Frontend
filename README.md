# NairaFlow frontend

Vite + React 18 application integrated with the documented Django API contract in [`docs/FRONTEND-API-ROUTES.md`](docs/FRONTEND-API-ROUTES.md).

## Setup

```sh
npm install
copy .env.example .env
npm run dev
```

The local Vite server runs at `http://localhost:3000` and proxies `/api` to the backend configured by `DEV_API_TARGET` (the example uses the hosted backend; set it to `http://localhost:8000` for local Django). The proxy setting is build tooling only and is not included in the browser bundle.

## Environment

Only these public build-time variables are read by the application:

| Variable | Local | Production |
|---|---|---|
| `VITE_API_URL` | `http://localhost:3000` | `https://nairaflow-python-backend-2.onrender.com` |
| `VITE_GOOGLE_CLIENT_ID` | Optional Google Identity Services web client ID | Same web client ID configured as backend `GOOGLE_CLIENT_ID` |
| `VITE_APP_ENV` | `development` | `production` |

`VITE_API_URL` must be the API origin only; the client appends `/api/v1`. Never put backend secrets, provider credentials, passwords or tokens in a `VITE_` variable. See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Scripts

```sh
npm run dev
npm run lint
npm run test:run
npm run build
npm run check:contract
npm run preview
```

## Application structure

- `src/lib/api/`: contract endpoints, bearer client, in-memory token store, pagination and downloads.
- `src/features/`: domain adapters, queries and components.
- `src/pages/`: routed screens; unsupported features are guarded by `src/lib/features.js`.
- `src/test/`: Vitest, Testing Library and MSW test setup. Money writes in tests use mocked responses only.

## Authentication and data flow

Access and refresh tokens exist in module memory only. Login, registration and Google sign-in store both tokens; protected requests attach the access token as a Bearer token. A 401 triggers one shared refresh request; rotated tokens replace the old pair. Logout sends the refresh token in JSON and clears local state. A full reload ends the session and requires the user to sign in again.

Financial amounts remain integer kobo in requests, adapters and comparisons. The backend is authoritative for fees, balances and final transaction status. Unsupported backend functions render as unavailable and are never simulated.

See [`docs/TESTING.md`](docs/TESTING.md) for mocked and manual checks.
