import { get } from './client.js'
import { EP } from './endpoints.js'
import { notAvailable } from './unavailable.js'

/**
 * GET wallet/transactions/ (page-number pagination). Contract filters: page, page_size, direction, type, status, date_from, date_to.
 * Page callers are rebuilt on this route in Parts 17-18.
 * @param {{ page?: number, page_size?: number, direction?: 'in'|'out', type?: string, status?: 'successful'|'reversed', date_from?: string, date_to?: string }} [params]
 */
export const listTransactions = (params, opts) => get(EP.wallet.transactions, { ...opts, params })

// There is no transaction detail endpoint: detail views open from the already-fetched row (Part 19).
export const getTransaction = notAvailable('Transaction details')
