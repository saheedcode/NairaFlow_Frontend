// Barrel kept so existing `import { ... } from '../lib/api.js'` lines still resolve.
// New code: `import { wallet, transfers, ApiError } from '../lib/api.js'` (domain namespaces; see ./api/index.js).
export * from './api/index.js'
