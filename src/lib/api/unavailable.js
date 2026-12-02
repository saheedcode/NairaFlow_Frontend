import { ApiError } from './errors.js'

/**
 * Stand-in for an api function whose backend endpoint does not exist (see docs/FRONTEND-API-ROUTES.md,
 * "Frontend paths that are not implemented"). It NEVER touches the network: it rejects with a 501 ApiError whose
 * code is `not_implemented`, which existing pages already treat as "not available on this server".
 * Later parts delete the callers; remove the stub together with its last caller.
 * @param {string} feature human name, e.g. 'Bill payments'
 */
export const notAvailable = (feature) => () =>
  Promise.reject(new ApiError({ status: 501, code: 'not_implemented', serverMessage: `${feature} is not available yet.` }))
