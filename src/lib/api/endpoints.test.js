import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EP, UNAVAILABLE } from './endpoints.js'

// The ONLY routes the backend implements (docs/FRONTEND-API-ROUTES.md), relative to /api/v1/. `{id}` stands for any id.
const SECTION_A_ROUTES = new Set([
  'auth/register/',
  'auth/login/',
  'auth/google/',
  'auth/refresh/',
  'auth/logout/',
  'auth/me/',
  'auth/password-reset/',
  'auth/password-reset/confirm/',
  'wallet/',
  'wallet/transactions/',
  'wallet/statement/',
  'kyc/status/',
  'bank/banks/',
  'bank/beneficiaries/',
  'bank/beneficiaries/{id}/review/',
  'wallet/withdrawals/quote/',
  'wallet/withdrawals/',
  'wallet/withdrawals/{id}/',
  'wallet/withdrawals/{id}/receipt/',
  'admin/earnings/',
  'admin/earnings/beneficiaries/',
  'admin/earnings/withdrawals/',
  'admin/earnings/withdrawals/{id}/',
  'admin/earnings/withdrawals/{id}/approve/',
  'admin/earnings/withdrawals/{id}/reject/',
])

function collectPaths(node, out = []) {
  for (const value of Object.values(node)) {
    if (typeof value === 'string') out.push(value)
    else if (typeof value === 'function') out.push(value('{id}'))
    else if (value && typeof value === 'object') collectPaths(value, out)
  }
  return out
}

describe('endpoint registry', () => {
  const paths = collectPaths(EP)

  it('contains only routes from the contract', () => {
    const unknown = paths.filter((p) => !SECTION_A_ROUTES.has(decodeURIComponent(p)))
    expect(unknown).toEqual([])
  })

  it('covers every contract route exactly once', () => {
    expect(new Set(paths.map(decodeURIComponent))).toEqual(SECTION_A_ROUTES)
    expect(paths).toHaveLength(SECTION_A_ROUTES.size)
  })

  it('uses relative paths with a trailing slash and no /api/v1 prefix', () => {
    for (const p of paths) {
      expect(p.startsWith('/')).toBe(false)
      expect(p).not.toMatch(/^api\/v1/)
      expect(p.endsWith('/')).toBe(true)
    }
  })

  it('url-encodes ids', () => {
    expect(EP.withdrawals.detail('a/b c')).toBe('wallet/withdrawals/a%2Fb%20c/')
  })

  it('never lists a real route as unavailable', () => {
    const live = new Set(paths.map(decodeURIComponent))
    for (const u of UNAVAILABLE.filter((x) => !x.outsideApi)) {
      // PATCH auth/me/ (profile update) shares a path with the real GET; only the method is unavailable.
      if (u.method === 'PATCH' && u.path === 'auth/me/') continue
      expect(live.has(u.path), `${u.method} ${u.path}`).toBe(false)
    }
  })
})

describe('UNAVAILABLE routes', () => {
  const dir = new URL('.', import.meta.url).pathname
  const apiModules = readdirSync(dir).filter((f) => f.endsWith('.js') && !f.endsWith('.test.js') && f !== 'endpoints.js')

  it('is never imported by src/lib/api modules', () => {
    for (const file of apiModules) {
      expect(readFileSync(join(dir, file), 'utf8'), file).not.toMatch(/\bUNAVAILABLE\b/)
    }
  })

  it('has no path used as a string literal in src/lib/api modules', () => {
    const literals = UNAVAILABLE.filter((u) => !(u.method === 'PATCH' && u.path === 'auth/me/')).map((u) => u.path)
    for (const file of apiModules) {
      const src = readFileSync(join(dir, file), 'utf8')
      for (const path of literals) {
        expect(src.includes(`'${path}'`) || src.includes(`"${path}"`) || src.includes(`\`${path}`), `${file} uses ${path}`).toBe(false)
      }
    }
  })

  it('has no "(assumed)" marker in the registry source', () => {
    expect(readFileSync(join(dir, 'endpoints.js'), 'utf8')).not.toContain('(assumed)')
  })
})
