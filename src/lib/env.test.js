import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseEnv } from './env.js'

const PROD_URL = 'https://nairaflow-python-backend-2.onrender.com'

describe('parseEnv', () => {
  it('accepts the local dev proxy origin and builds the api base', () => {
    const e = parseEnv({ VITE_API_URL: 'http://localhost:5173/', VITE_APP_ENV: 'development' }, { isProd: false })
    expect(e.problems).toEqual([])
    expect(e.apiBase).toBe('http://localhost:5173/api/v1')
  })

  it('accepts the production origin', () => {
    const e = parseEnv({ VITE_API_URL: PROD_URL, VITE_APP_ENV: 'production' }, { isProd: true })
    expect(e.problems).toEqual([])
    expect(e.apiBase).toBe(`${PROD_URL}/api/v1`)
  })

  it('rejects a missing value', () => {
    const e = parseEnv({}, { isProd: false })
    expect(e.problems[0]).toMatch(/VITE_API_URL is not set/)
    expect(e.apiBase).toBe('')
  })

  it('rejects a non-http(s) scheme', () => {
    const e = parseEnv({ VITE_API_URL: 'ftp://api.example.com' }, { isProd: false })
    expect(e.problems.join(' ')).toMatch(/http:\/\/ or https:\/\//)
    expect(e.apiBase).toBe('')
  })

  it('rejects text that is not a URL', () => {
    expect(parseEnv({ VITE_API_URL: 'not a url' }, { isProd: false }).problems.join()).toMatch(/not a valid URL/)
  })

  it('rejects http in production', () => {
    const e = parseEnv({ VITE_API_URL: 'http://api.example.com' }, { isProd: true })
    expect(e.problems.join(' ')).toMatch(/https/)
  })

  it('allows http outside production', () => {
    expect(parseEnv({ VITE_API_URL: 'http://api.example.com' }, { isProd: false }).problems).toEqual([])
  })

  it.each(['http://localhost:8000', 'https://localhost', 'https://127.0.0.1:8000', 'https://[::1]'])(
    'rejects %s in a production build',
    (url) => {
      const e = parseEnv({ VITE_API_URL: url }, { isProd: true })
      expect(e.problems.join(' ')).toMatch(/localhost/)
      expect(e.apiBase).toBe('')
    }
  )

  it.each([`${PROD_URL}/api/v1`, `${PROD_URL}/api/v1/`, 'http://localhost:5173/api/v1', `${PROD_URL}/API/V1`])(
    'rejects a value ending in /api/v1: %s',
    (url) => {
      const e = parseEnv({ VITE_API_URL: url }, { isProd: false })
      expect(e.problems).toContain('VITE_API_URL must be the origin only; the client appends /api/v1')
      expect(e.apiBase).toBe('')
    }
  )

  it.each([`${PROD_URL}/v1`, `${PROD_URL}/nested/path`, `${PROD_URL}?key=value`, `${PROD_URL}/#api`])(
    'rejects non-origin URL components: %s',
    (url) => {
      const e = parseEnv({ VITE_API_URL: url }, { isProd: false })
      expect(e.problems.join(' ')).toMatch(/origin only/)
      expect(e.apiBase).toBe('')
    }
  )

  it('does not reject an origin that merely contains api in its host', () => {
    expect(parseEnv({ VITE_API_URL: 'https://api.v1.example.com' }, { isProd: true }).problems).toEqual([])
  })

  it('rejects an unknown app env', () => {
    expect(parseEnv({ VITE_API_URL: PROD_URL, VITE_APP_ENV: 'prod' }, { isProd: true }).problems.join()).toMatch(/VITE_APP_ENV/)
  })

  it('returns only the three public values (no other keys leak through)', () => {
    const e = parseEnv({ VITE_API_URL: PROD_URL, VITE_GOOGLE_CLIENT_ID: ' abc ', VITE_SECRET: 'x' }, { isProd: true })
    expect(e.googleClientId).toBe('abc')
    expect(JSON.stringify(e)).not.toContain('VITE_SECRET')
  })
})

describe('bundle hygiene', () => {
  it('never reads the whole import.meta.env object (that would bundle every VITE_ variable)', () => {
    const walk = (dir) =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f)
        return statSync(p).isDirectory() ? walk(p) : /\.(js|jsx)$/.test(f) && !/\.test\./.test(f) ? [p] : []
      })
    const offenders = walk(new URL('..', import.meta.url).pathname).filter((p) =>
      /import\.meta\.env(?!\.[A-Z_]+)/.test(readFileSync(p, 'utf8'))
    )
    expect(offenders).toEqual([])
  })

  it('reads only VITE_API_URL, VITE_GOOGLE_CLIENT_ID and VITE_APP_ENV by name (plus PROD)', () => {
    const src = readFileSync(new URL('./env.js', import.meta.url), 'utf8')
    const names = [...src.matchAll(/import\.meta\.env\.([A-Z_]+)/g)].map((m) => m[1])
    expect([...new Set(names)].sort()).toEqual(['PROD', 'VITE_API_URL', 'VITE_APP_ENV', 'VITE_GOOGLE_CLIENT_ID'])
  })
})
