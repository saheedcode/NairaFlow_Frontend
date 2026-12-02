import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownToLine, Building2, Landmark } from 'lucide-react'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, EmptyState, ErrorState, Field, Modal, MoneyInput, Skeleton, useToast } from '../components/ui/index.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useIdempotentSubmit } from '../hooks/useIdempotentSubmit.js'
import { useInvalidateAfterMoneyAction } from '../hooks/useInvalidateAfterMoneyAction.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { useWalletBlock } from '../features/dashboard/useDashboardData.js'
import { listBanks, listBeneficiaries, saveBeneficiary } from '../lib/api/banks.js'
import { createWithdrawal, getWithdrawal, getWithdrawalReceipt, listWithdrawals, quoteWithdrawal } from '../lib/api/wallet.js'
import { ApiError } from '../lib/api/errors.js'
import { fetchCursor } from '../lib/api/pagination.js'
import { formatNaira, parseNairaToKobo } from '../lib/money.js'
import { isUnknownOutcomeError } from '../lib/idempotency.js'

const FINAL_STATES = new Set(['successful', 'failed', 'reversed'])
const str = (v) => (v === null || v === undefined ? '' : String(v))
const getRows = (data) => Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : []

function stateText(state) {
  const labels = {
    initiated: 'In progress',
    pending_approval: 'Waiting for approval',
    processing: 'In progress',
    needs_review: 'Under review',
    successful: 'Successful',
    failed: 'Failed',
    reversed: 'Reversed',
  }
  return labels[state] || 'Status pending'
}

function beneficiaryName(b) {
  return str(b?.account_name_masked || b?.account_name || b?.bank_name || 'Bank account')
}

export default function Withdrawals() {
  usePageTitle('Withdraw to bank')
  const { id } = useParams()
  const navigate = useNavigate()
  const { role } = useAuth()
  const queryClient = useQueryClient()
  const toast = useToast()
  const invalidateMoney = useInvalidateAfterMoneyAction()
  const { wallet } = useWalletBlock()
  const accountRef = useRef(null)
  const quoteController = useRef(null)
  const [bankCode, setBankCode] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [amountText, setAmountText] = useState('')
  const [beneficiaryId, setBeneficiaryId] = useState('')
  const [quote, setQuote] = useState(null)
  const [quoteAt, setQuoteAt] = useState(0)
  const [quoteError, setQuoteError] = useState(null)
  const [quotePending, setQuotePending] = useState(false)
  const [writeError, setWriteError] = useState(null)
  const [showConfirm, setShowConfirm] = useState(false)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [recoveryValues, setRecoveryValues] = useState(null)
  const startedAt = useRef(0)
  const customer = role === 'customer'

  const banks = useQuery({
    queryKey: ['nf', 'banks'],
    queryFn: ({ signal }) => listBanks({ signal }),
    enabled: customer,
    staleTime: 60 * 60_000,
  })
  const beneficiaries = useQuery({
    queryKey: ['nf', 'beneficiaries'],
    queryFn: ({ signal }) => listBeneficiaries({ signal }),
    enabled: customer,
    staleTime: 30_000,
    refetchInterval: (query) => {
      const pending = getRows(query.state.data).some((b) => b?.status === 'pending_review')
      return pending && document.visibilityState === 'visible' ? 15_000 : false
    },
  })
  const beneficiaryRows = useMemo(() => getRows(beneficiaries.data), [beneficiaries.data])
  const activeBeneficiaries = useMemo(() => beneficiaryRows.filter((b) => b?.status === 'active' && b?.id != null), [beneficiaryRows])
  const chosenBeneficiary = activeBeneficiaries.find((b) => String(b.id) === beneficiaryId) || null

  const addBeneficiary = useIdempotentSubmit((body, options) => saveBeneficiary(body, options))
  const submitWithdrawal = useIdempotentSubmit((body, options) => createWithdrawal(body, options))
  const confirmingUnknown = submitWithdrawal.status === 'confirming'

  const recovery = useQuery({
    queryKey: ['nf', 'wallet', 'withdrawals', 'recovery', recoveryValues],
    queryFn: ({ signal }) => listWithdrawals({ page_size: 100 }, { signal }),
    enabled: customer && confirmingUnknown && Boolean(recoveryValues),
    refetchInterval: (query) => query.state.status !== 'error' && document.visibilityState === 'visible' ? 5_000 : false,
    refetchOnWindowFocus: true,
  })

  useEffect(() => {
    const rows = getRows(recovery.data)
    if (!recoveryValues || !rows.length) return
    const match = rows.find((row) => {
      const rowBeneficiary = row?.beneficiary?.id ?? row?.beneficiary_id
      const time = Date.parse(row?.created_at || '')
      return Number(row?.amount_kobo) === recoveryValues.amount_kobo
        && String(rowBeneficiary) === String(recoveryValues.beneficiary_id)
        && Number.isFinite(time)
        && time >= startedAt.current - 60_000
    })
    if (match?.id != null) {
      setRecoveryValues(null)
      navigate(`/dashboard/withdrawals/${encodeURIComponent(String(match.id))}`, { replace: true })
    }
  }, [recovery.data, recoveryValues, navigate])

  const detail = useQuery({
    queryKey: ['nf', 'wallet', 'withdrawals', 'detail', id],
    queryFn: ({ signal }) => getWithdrawal(id, { signal }),
    enabled: customer && Boolean(id),
    staleTime: 0,
    refetchInterval: (query) => {
      const state = query.state.data?.state
      return state && !FINAL_STATES.has(state) && document.visibilityState === 'visible' ? 5_000 : false
    },
    refetchOnWindowFocus: true,
  })
  const receipt = useQuery({
    queryKey: ['nf', 'wallet', 'withdrawals', 'receipt', id],
    queryFn: ({ signal }) => getWithdrawalReceipt(id, { signal }),
    enabled: customer && Boolean(id) && receiptOpen,
    staleTime: 60_000,
  })
  const history = useInfiniteQuery({
    queryKey: ['nf', 'wallet', 'withdrawals', 'history'],
    queryFn: ({ pageParam, signal }) => fetchCursor({ path: 'wallet/withdrawals/', cursor: pageParam, page_size: 20, signal }),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: customer && !id,
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  })
  const historyRows = history.data?.pages.flatMap((page) => page.results) || []

  useEffect(() => () => {
    if (accountRef.current) accountRef.current.value = ''
    quoteController.current?.abort()
  }, [])

  function clearQuote() {
    quoteController.current?.abort()
    quoteController.current = null
    setQuote(null)
    setQuoteError(null)
    setQuotePending(false)
  }

  async function provision(e) {
    e.preventDefault()
    if (!/^\d{10}$/.test(accountNumber) || !bankCode) return
    const out = await addBeneficiary.submit({ bank_code: bankCode, account_number: accountNumber })
    if (out.ok) {
      const name = out.data?.resolved_account_name
      setAccountNumber('')
      setBankCode('')
      if (accountRef.current) accountRef.current.value = ''
      await queryClient.invalidateQueries({ queryKey: ['nf', 'beneficiaries'] })
      toast.success(name ? `Account added for ${name}. It must be approved before use.` : 'Account added. It must be approved before use.')
    }
  }

  async function requestQuote(values) {
    quoteController.current?.abort()
    const controller = new AbortController()
    quoteController.current = controller
    setQuotePending(true)
    setQuote(null)
    setQuoteError(null)
    try {
      const result = await quoteWithdrawal(values, { signal: controller.signal })
      if (quoteController.current !== controller) return
      if (!Number.isSafeInteger(result?.amount_kobo) || !Number.isSafeInteger(result?.fee_kobo) || !Number.isSafeInteger(result?.total_debit_kobo)) {
        throw new ApiError({ status: 0, code: 'invalid_response', serverMessage: 'The withdrawal quote was incomplete.' })
      }
      setQuote(result)
      setQuoteAt(Date.now())
      setShowConfirm(true)
      return true
    } catch (error) {
      if (!controller.signal.aborted && quoteController.current === controller) setQuoteError(error)
      return false
    } finally {
      if (quoteController.current === controller) {
        quoteController.current = null
        setQuotePending(false)
      }
    }
  }

  async function getQuote(e) {
    e.preventDefault()
    const parsed = parseNairaToKobo(amountText)
    if (!chosenBeneficiary || parsed.kobo === null || wallet?.active !== true || submitWithdrawal.isBusy) return
    await requestQuote({ beneficiary_id: Number(chosenBeneficiary.id), amount_kobo: parsed.kobo })
  }

  async function confirmWithdrawal() {
    if (!chosenBeneficiary || !quote || submitWithdrawal.isBusy) return
    const parsed = parseNairaToKobo(amountText)
    if (parsed.kobo === null) return
    const values = { beneficiary_id: Number(chosenBeneficiary.id), amount_kobo: parsed.kobo }
    setWriteError(null)
    setShowConfirm(false)
    if (Date.now() - quoteAt > 60_000) {
      await requestQuote(values)
      return
    }
    startedAt.current = Date.now()
    const result = await submitWithdrawal.submit(values)
    if (result.ok) {
      await invalidateMoney()
      queryClient.invalidateQueries({ queryKey: ['nf', 'wallet', 'withdrawals'] })
      navigate(`/dashboard/withdrawals/${encodeURIComponent(String(result.data.id))}`)
      return
    }
    setWriteError(result.error)
    if (isUnknownOutcomeError(result.error)) setRecoveryValues(values)
  }

  if (!customer) {
    return <Card><p role="status">Bank withdrawals are currently available to customer accounts only.</p></Card>
  }

  if (id) {
    const withdrawal = detail.data
    return (
      <div className="relative mx-auto max-w-[960px] space-y-6">
        <HeaderWash />
        <PageHeader icon={Landmark} title="Withdrawal status" subtitle="Status and amounts are provided by the backend." />
        <Card aria-live="polite">
          {detail.isPending ? <Skeleton className="h-28 w-full" /> : detail.isError ? <ErrorState error={detail.error} title="Couldn't load this withdrawal" onRetry={() => detail.refetch()} retrying={detail.isFetching} /> : withdrawal ? (
            <>
              <p className="text-xl font-extrabold">{stateText(withdrawal.state)}</p>
              <dl className="mt-4 divide-y divide-slate-100">
                <Info label="Amount" value={formatNaira(withdrawal.amount_kobo)} />
                <Info label="Fee" value={formatNaira(withdrawal.fee_kobo)} />
                <Info label="Total debit" value={formatNaira(withdrawal.total_debit_kobo)} />
                <Info label="Beneficiary" value={beneficiaryName(withdrawal.beneficiary)} />
                <Info label="Reference" value={withdrawal.provider_reference || '—'} />
                <Info label="Created" value={withdrawal.created_at || '—'} />
              </dl>
              {!FINAL_STATES.has(withdrawal.state) && <p className="mt-4 text-sm text-ink-500">We are checking for updates while this page is open.</p>}
              {FINAL_STATES.has(withdrawal.state) && <Button variant="outline" className="mt-5" onClick={() => setReceiptOpen(true)}>View receipt</Button>}
              <Button variant="outline" className="mt-5" onClick={() => navigate('/dashboard/send')}>Back to withdrawals</Button>
            </>
          ) : null}
        </Card>
        <Modal open={receiptOpen} onClose={() => setReceiptOpen(false)} title="Withdrawal receipt" description="Receipt details come from the backend." printable>
          {receipt.isPending ? <Skeleton className="h-28 w-full" /> : receipt.isError ? <ErrorState error={receipt.error} title="Couldn't load this receipt" onRetry={() => receipt.refetch()} retrying={receipt.isFetching} /> : receipt.data ? (
            <div className="space-y-3">
              <h2 className="text-xl font-extrabold">NairaFlow withdrawal</h2>
              <dl className="divide-y divide-slate-100">
                <Info label="Status" value={stateText(receipt.data.state)} />
                <Info label="Amount" value={formatNaira(receipt.data.amount_kobo)} />
                <Info label="Fee" value={formatNaira(receipt.data.fee_kobo)} />
                <Info label="Total debit" value={formatNaira(receipt.data.total_debit_kobo)} />
                <Info label="Beneficiary" value={beneficiaryName(receipt.data.beneficiary)} />
                <Info label="Reference" value={receipt.data.provider_reference || '—'} />
                <Info label="Created" value={receipt.data.created_at || '—'} />
                <Info label="Completed" value={receipt.data.completed_at || '—'} />
              </dl>
              <Button onClick={() => window.print()}>Print / Save as PDF</Button>
            </div>
          ) : null}
        </Modal>
      </div>
    )
  }

  const addError = addBeneficiary.error
  const amount = parseNairaToKobo(amountText)
  const withdrawalErrorText = writeError?.status === 403 || writeError?.status === 501
    ? 'Bank withdrawals are unavailable on this server right now.'
    : writeError?.fields?.amount_kobo || writeError?.fields?.beneficiary_id || writeError?.serverMessage

  return (
    <div className="relative mx-auto max-w-[1280px] space-y-6">
      <HeaderWash />
      <PageHeader icon={Landmark} title="Withdraw to bank" subtitle="Add a bank beneficiary, then request a withdrawal." />
      {wallet && !wallet.active && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">Your wallet is {wallet.status}. Withdrawals are disabled until it is active.</p>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-extrabold">Add a bank beneficiary</h2>
          <p className="mt-1 text-sm text-ink-500">New beneficiaries need review before they can be used.</p>
          {banks.isPending ? <Skeleton className="mt-4 h-20 w-full" /> : banks.isError ? <ErrorState error={banks.error} title="Bank list unavailable" onRetry={() => banks.refetch()} retrying={banks.isFetching} /> : (
            <form className="mt-4 space-y-4" onSubmit={provision} autoComplete="off">
              <Field label="Bank" required error={addError?.fields?.bank_code}>
                {(props) => (
                  <select {...props} className="field w-full" value={bankCode} onChange={(e) => setBankCode(e.target.value)}>
                    <option value="">Choose a bank</option>
                    {getRows(banks.data).map((bank) => <option key={bank.code} value={bank.code}>{bank.name}</option>)}
                  </select>
                )}
              </Field>
              <Field label="Account number" required hint="Enter the 10-digit account number. It is not saved by this app." error={accountNumber && !/^\d{10}$/.test(accountNumber) ? 'Enter exactly 10 digits.' : addError?.fields?.account_number}>
                {(props) => <input {...props} ref={accountRef} className="field w-full" inputMode="numeric" maxLength={10} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))} />}
              </Field>
              {addError && <ErrorState error={addError} title="Couldn't add this beneficiary" />}
              <Button type="submit" disabled={!bankCode || !/^\d{10}$/.test(accountNumber) || addBeneficiary.isBusy} loading={addBeneficiary.isBusy} loadingText="Adding account…">Add beneficiary</Button>
            </form>
          )}
          {addBeneficiary.result && <p role="status" className="mt-3 text-sm text-brand-700">Beneficiary status: {str(addBeneficiary.result.state || addBeneficiary.result.beneficiary?.status || 'pending_review').replace(/_/g, ' ')}.</p>}
        </Card>

        <Card>
          <h2 className="text-lg font-extrabold">Request a withdrawal</h2>
          <p className="mt-1 text-sm text-ink-500">Only an active beneficiary can be selected. A quote is not a reservation.</p>
          {beneficiaries.isPending ? <Skeleton className="mt-4 h-24 w-full" /> : beneficiaries.isError ? <ErrorState error={beneficiaries.error} title="Couldn't load your beneficiaries" onRetry={() => beneficiaries.refetch()} retrying={beneficiaries.isFetching} /> : (
            <form className="mt-4 space-y-4" onSubmit={getQuote} noValidate>
              <Field label="Verified beneficiary" required error={quoteError?.fields?.beneficiary_id}>
                {(props) => (
                  <select {...props} className="field w-full" value={beneficiaryId} disabled={confirmingUnknown} onChange={(e) => { setBeneficiaryId(e.target.value); clearQuote() }}>
                    <option value="">Choose an active beneficiary</option>
                    {activeBeneficiaries.map((b) => <option key={b.id} value={b.id}>{beneficiaryName(b)} · {b.bank_name} · ••••{b.account_last4}</option>)}
                  </select>
                )}
              </Field>
              <MoneyInput label="Amount" value={amountText} disabled={confirmingUnknown} hint={wallet?.balanceKobo != null ? `Wallet balance: ${formatNaira(wallet.balanceKobo)}. The backend validates available funds and limits.` : undefined} onChange={(value) => { setAmountText(value); clearQuote() }} required showErrors={Boolean(amountText)} error={quoteError?.fields?.amount_kobo} />
              {activeBeneficiaries.length === 0 && <p className="text-sm text-ink-500">No verified beneficiaries yet. Add one above and wait for review.</p>}
              {quoteError && <ErrorState error={quoteError} title="Couldn't get a withdrawal quote" />}
              {writeError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{withdrawalErrorText || 'The withdrawal request could not be completed. Check the status before trying again.'}</p>}
              {confirmingUnknown && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Confirming the withdrawal. Do not submit it again. We are checking your withdrawal history.</p>}
              <Button type="submit" disabled={!beneficiaryId || amount.kobo === null || !activeBeneficiaries.length || wallet?.active !== true || quotePending || confirmingUnknown} loading={quotePending} loadingText="Getting quote…">Get quote</Button>
              {quote && <div className="rounded-xl bg-slate-50 p-3 text-sm">
                <p>Amount: <strong>{formatNaira(quote.amount_kobo)}</strong></p>
                <p>Fee: <strong>{formatNaira(quote.fee_kobo)}</strong></p>
                <p>Total debit: <strong>{formatNaira(quote.total_debit_kobo)}</strong></p>
                <Button type="button" className="mt-3" onClick={() => setShowConfirm(true)}>Review withdrawal</Button>
              </div>}
            </form>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-extrabold">Withdrawal history</h2><Button variant="outline" onClick={() => history.refetch()} loading={history.isFetching}>Refresh</Button></div>
        {history.isPending ? <Skeleton className="mt-4 h-28 w-full" /> : history.isError ? <ErrorState error={history.error} title="Couldn't load withdrawal history" onRetry={() => history.refetch()} retrying={history.isFetching} /> : historyRows.length ? (
          <>
            <ul className="mt-3 divide-y divide-slate-100">
              {historyRows.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span><span className="block font-bold">{beneficiaryName(row.beneficiary)}</span><span className="text-sm text-ink-500">{stateText(row.state)} · {row.created_at || ''}</span></span>
                <span className="font-extrabold">{formatNaira(row.amount_kobo)}</span>
                <Button variant="outline" onClick={() => navigate(`/dashboard/withdrawals/${encodeURIComponent(String(row.id))}`)}>View status</Button>
              </li>)}
            </ul>
            {history.hasNextPage && <Button variant="outline" onClick={() => history.fetchNextPage()} loading={history.isFetchingNextPage}>Load more</Button>}
          </>
        ) : <EmptyState icon={ArrowDownToLine} title="No withdrawals yet" description="Your withdrawal history will appear here." />}
      </Card>

      <Modal open={showConfirm} onClose={() => setShowConfirm(false)} title="Confirm withdrawal" description="Review the details returned by the backend.">
        <dl className="divide-y divide-slate-100">
          <Info label="Beneficiary" value={beneficiaryName(chosenBeneficiary)} />
          <Info label="Bank" value={chosenBeneficiary?.bank_name || '—'} />
          <Info label="Account" value={`••••${chosenBeneficiary?.account_last4 || '----'}`} />
          <Info label="Amount" value={formatNaira(quote?.amount_kobo)} />
          <Info label="Fee" value={formatNaira(quote?.fee_kobo)} />
          <Info label="Total debit" value={formatNaira(quote?.total_debit_kobo)} />
        </dl>
        <p className="mt-3 text-xs text-ink-500">The quote is not a reservation; the backend validates the withdrawal when submitted.</p>
        <div className="mt-5 flex justify-end gap-3">
          <Button variant="outline" onClick={() => setShowConfirm(false)}>Cancel</Button>
          <Button onClick={confirmWithdrawal} disabled={submitWithdrawal.isBusy} loading={submitWithdrawal.isBusy} loadingText="Submitting…">Confirm withdrawal</Button>
        </div>
      </Modal>
    </div>
  )
}

function Info({ label, value }) {
  return <div className="grid gap-1 py-2 sm:grid-cols-[9rem_1fr]"><dt className="text-sm text-ink-500">{label}</dt><dd className="break-words font-semibold">{value || '—'}</dd></div>
}
