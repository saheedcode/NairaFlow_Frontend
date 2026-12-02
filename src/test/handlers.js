import { http, HttpResponse } from 'msw'

// Default MSW handlers. Later parts add per-domain handlers mirroring Section A.
// `__test__/ping` exists only to prove MSW is wired; it is not a backend endpoint.
//
// Every handler mirrors a REAL backend route (docs/FRONTEND-API-ROUTES.md). Tests override them with server.use(...).
export const handlers = [
  // Health probes live on the API origin, outside /api/v1 (Part 6).
  http.get('*/healthz/', () => HttpResponse.json({ status: 'ok' })),
  http.get('*/readyz/', () => HttpResponse.json({ status: 'ok' })),
  http.get('*/api/v1/__test__/ping', () => HttpResponse.json({ ok: true })),
  http.get('*/api/v1/wallet/', () =>
    HttpResponse.json({
      balance_kobo: 0,
      balance_naira: '0.00',
      currency: 'NGN',
      status: 'active',
      tier: 1,
      daily_outflow_kobo: 0,
      remaining_daily_limit_kobo: 0,
      limits: { daily_limit_kobo: 0, max_balance_kobo: 0, per_transaction_kobo: null },
    }),
  ),
  http.get('*/api/v1/kyc/status/', () => HttpResponse.json({ tier: 1, tier_name: 'Tier 1', status: 'approved', next_tier: null })),
  http.get('*/api/v1/wallet/transactions/', () => HttpResponse.json({ count: 0, next: null, previous: null, results: [] })),
]
