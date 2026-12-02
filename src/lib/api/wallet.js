import { get, post } from './client.js'
import { EP } from './endpoints.js'
import { notAvailable } from './unavailable.js'
import { download } from './download.js'

/**
 * Money values are integer kobo (`*_kobo`). Contract: GET wallet/ -> { balance_kobo, balance_naira, currency, status, tier,
 * daily_outflow_kobo, remaining_daily_limit_kobo, limits: { daily_limit_kobo, max_balance_kobo, per_transaction_kobo|null } }.
 */

/** @returns {Promise<object>} */
export const getWallet = (opts) => get(EP.wallet.summary, opts)

/** Fetch the JSON wallet statement for the required date range. */
export const getStatement = (params, opts) => get(EP.wallet.statement, { ...opts, params })

/** Download the backend-generated CSV without transforming its contents. */
export const downloadStatement = (params, opts) =>
  download(EP.wallet.statement, { ...params, export: 'csv' }, { ...opts, fallbackName: 'nairaflow-statement.csv' })

/** Customer bank-withdrawal operations. Money stays in integer kobo. */
export const quoteWithdrawal = (body, opts) => post(EP.withdrawals.quote, body, opts)
export const createWithdrawal = (body, opts) => post(EP.withdrawals.collection, body, opts)
export const listWithdrawals = (params, opts) => get(EP.withdrawals.collection, { ...opts, params })
export const getWithdrawal = (id, opts) => get(EP.withdrawals.detail(id), opts)
export const getWithdrawalReceipt = (id, opts) => get(EP.withdrawals.receipt(id), opts)

// No funding-account or funding-history endpoint exists. Callers are removed in Part 37.
export const getFundingAccount = notAvailable('Add money')
export const listFunding = notAvailable('Funding history')
export const createFundingAccount = notAvailable('Add money')
