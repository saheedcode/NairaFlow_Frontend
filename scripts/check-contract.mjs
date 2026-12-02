import { readFile } from 'node:fs/promises'
import { EP, UNAVAILABLE } from '../src/lib/api/endpoints.js'

const manifest = JSON.parse(await readFile(new URL('../docs/contract-routes.json', import.meta.url), 'utf8'))
const route = (method, path) => `${method} ${path}`
const sampleId = '__id__'
const actualRoutes = [
  ['POST', EP.auth.register],
  ['POST', EP.auth.login],
  ['POST', EP.auth.google],
  ['POST', EP.auth.refresh],
  ['POST', EP.auth.logout],
  ['GET', EP.auth.me],
  ['POST', EP.auth.passwordReset],
  ['POST', EP.auth.passwordResetConfirm],
  ['GET', EP.wallet.summary],
  ['GET', EP.wallet.transactions],
  ['GET', EP.wallet.statement],
  ['GET', EP.kyc.status],
  ['GET', EP.bank.banks],
  ['GET', EP.bank.beneficiaries],
  ['POST', EP.bank.beneficiaries],
  ['POST', EP.bank.beneficiaryReview(sampleId)],
  ['POST', EP.withdrawals.quote],
  ['GET', EP.withdrawals.collection],
  ['POST', EP.withdrawals.collection],
  ['GET', EP.withdrawals.detail(sampleId)],
  ['GET', EP.withdrawals.receipt(sampleId)],
  ['GET', EP.adminEarnings.summary],
  ['GET', EP.adminEarnings.beneficiaries],
  ['POST', EP.adminEarnings.beneficiaries],
  ['GET', EP.adminEarnings.withdrawals],
  ['POST', EP.adminEarnings.withdrawals],
  ['GET', EP.adminEarnings.withdrawal(sampleId)],
  ['POST', EP.adminEarnings.approve(sampleId)],
  ['POST', EP.adminEarnings.reject(sampleId)],
].map(([method, path]) => route(method, path.replace(sampleId, ':id')))

const expectedRoutes = manifest.routes.map(({ method, path }) => route(method, path))
const unavailableRoutes = new Set(UNAVAILABLE.filter((item) => !item.outsideApi).map(({ method, path }) => route(method, path)))
const missing = expectedRoutes.filter((item) => !actualRoutes.includes(item))
const undocumented = actualRoutes.filter((item) => !expectedRoutes.includes(item))
const forbidden = actualRoutes.filter((item) => unavailableRoutes.has(item))

if (missing.length || undocumented.length || forbidden.length) {
  if (missing.length) console.error(`Missing contract routes:\n${missing.map((item) => `  ${item}`).join('\n')}`)
  if (undocumented.length) console.error(`Undocumented frontend routes:\n${undocumented.map((item) => `  ${item}`).join('\n')}`)
  if (forbidden.length) console.error(`Unsupported frontend routes:\n${forbidden.map((item) => `  ${item}`).join('\n')}`)
  process.exitCode = 1
} else {
  console.log(`Contract route check passed (${actualRoutes.length} method/path pairs).`)
}
