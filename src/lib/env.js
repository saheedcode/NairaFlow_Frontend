// Validated, read-only view of the three public build-time variables.
// Only VITE_API_URL, VITE_GOOGLE_CLIENT_ID and VITE_APP_ENV may exist in the bundle. No secrets here, ever.
//
// VITE_API_URL is the ORIGIN only (e.g. https://nairaflow-python-backend-2.onrender.com). The client appends /api/v1.

const APP_ENVS = ['development', 'staging', 'production', 'test']
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/

/** Pure validator so it can be unit tested with arbitrary input. */
export function parseEnv(raw, { isProd }) {
  const problems = []
  const apiUrl = String(raw.VITE_API_URL ?? '')
    .trim()
    .replace(/\/+$/, '')

  if (!apiUrl) {
    problems.push('VITE_API_URL is not set. Copy .env.example to .env and set it (see docs/DEPLOYMENT.md for production).')
  } else {
    try {
      const u = new URL(apiUrl)
      if (!/^https?:$/.test(u.protocol)) problems.push('VITE_API_URL must start with http:// or https://')
      if (u.username || u.password || u.search || u.hash) {
        problems.push('VITE_API_URL must be an origin only; remove any path, credentials, query, or fragment.')
      }
      if (u.pathname !== '/' && !/\/api\/v1\/?$/i.test(u.pathname)) {
        problems.push('VITE_API_URL must be an origin only; remove any path.')
      }
      if (isProd && u.protocol !== 'https:') problems.push('VITE_API_URL must use https:// in production builds.')
      if (isProd && LOCAL_HOST.test(u.hostname)) {
        problems.push('VITE_API_URL points at localhost in a production build. Set the real API origin.')
      }
      if (/\/api\/v1$/i.test(u.pathname.replace(/\/+$/, ''))) {
        problems.push('VITE_API_URL must be the origin only; the client appends /api/v1')
      }
    } catch {
      problems.push(`VITE_API_URL is not a valid URL: "${apiUrl}"`)
    }
  }

  const appEnv = String(raw.VITE_APP_ENV ?? (isProd ? 'production' : 'development')).trim()
  if (!APP_ENVS.includes(appEnv)) problems.push(`VITE_APP_ENV must be one of ${APP_ENVS.join(', ')} (got "${appEnv}").`)

  const googleClientId = String(raw.VITE_GOOGLE_CLIENT_ID ?? '').trim()

  // A bad API url never becomes a usable base: apiBase stays empty so no request can be sent to a wrong place.
  const apiOk = Boolean(apiUrl) && !problems.some((p) => p.startsWith('VITE_API_URL'))
  return { apiUrl, apiBase: apiOk ? `${apiUrl}/api/v1` : '', googleClientId, appEnv, problems }
}

const isProd = import.meta.env.PROD
// Read the three variables by name: passing the whole env object would put EVERY VITE_ variable into the bundle.
export const env = parseEnv(
  {
    VITE_API_URL: import.meta.env.VITE_API_URL,
    VITE_GOOGLE_CLIENT_ID: import.meta.env.VITE_GOOGLE_CLIENT_ID,
    VITE_APP_ENV: import.meta.env.VITE_APP_ENV,
  },
  { isProd }
)

/** True when API-dependent routes can safely run. */
export const isApiConfigured = env.problems.length === 0
/** Production build with a bad config: API-dependent routes show the configuration banner instead. */
export const isConfigBroken = isProd && !isApiConfigured

if (env.problems.length) {
  const message = `NairaFlow configuration error:\n- ${env.problems.join('\n- ')}`
  // Dev/test: fail loudly with a readable message.
  // Production: never fall back to localhost; keep the marketing pages alive and show a banner on API-dependent routes.
  if (!isProd) throw new Error(message)
  console.error(message)
}
