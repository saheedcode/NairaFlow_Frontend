import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Landmark } from 'lucide-react'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, EmptyState, ErrorState, Field, Modal, MoneyInput, Skeleton, useToast } from '../components/ui/index.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useIdempotentSubmit } from '../hooks/useIdempotentSubmit.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { listBanks } from '../lib/api/banks.js'
import { addBeneficiary, approveWithdrawal, createWithdrawal, earningsSummary, getWithdrawal, listBeneficiaries, listWithdrawals, rejectWithdrawal } from '../lib/api/admin.js'
import { fetchCursor } from '../lib/api/pagination.js'
import { formatNaira, parseNairaToKobo } from '../lib/money.js'

const FINAL = new Set(['successful', 'failed', 'reversed'])
const str = (v) => (v === null || v === undefined ? '' : String(v))
const rowsOf = (data) => Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : []
const stateLabel = (state) => ({
  initiated: 'In progress',
  pending_approval: 'Waiting for a second administrator',
  processing: 'In progress',
  needs_review: 'Under review',
  successful: 'Successful',
  failed: 'Failed',
  reversed: 'Reversed',
}[state] || 'Status pending')

export default function AdminWithdrawals() {
  const { id } = useParams()
  usePageTitle(id ? 'Admin withdrawal details' : 'Admin earnings withdrawals')
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const accountRef = useRef(null)
  const [bankCode, setBankCode] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [stepUp, setStepUp] = useState('')
  const [beneficiaryId, setBeneficiaryId] = useState('')
  const [amountText, setAmountText] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [operation, setOperation] = useState(null)
  const [reason, setReason] = useState('')
  const [actionPassword, setActionPassword] = useState('')
  const [actionError, setActionError] = useState(null)
  const [recoveryValues, setRecoveryValues] = useState(null)
  const startedAt = useRef(0)

  const summary = useQuery({
    queryKey: ['nf', 'admin', 'earnings', 'summary'],
    queryFn: ({ signal }) => earningsSummary({ signal }),
    enabled: !id,
    staleTime: 30_000,
  })
  const banks = useQuery({ queryKey: ['nf', 'banks'], queryFn: ({ signal }) => listBanks({ signal }), enabled: !id, staleTime: 60 * 60_000 })
  const beneficiaries = useQuery({ queryKey: ['nf', 'admin', 'earnings', 'beneficiaries'], queryFn: ({ signal }) => listBeneficiaries({}, { signal }), enabled: !id, staleTime: 30_000 })
  const active = useMemo(() => rowsOf(beneficiaries.data).filter((b) => b?.status === 'active' && b?.id != null), [beneficiaries.data])
  const selectedBeneficiary = active.find((b) => String(b.id) === beneficiaryId)
  const addTarget = useIdempotentSubmit((body, options) => addBeneficiary(body, options))
  const createTarget = useIdempotentSubmit((body, options) => createWithdrawal(body, options))

  useEffect(() => () => {
    if (accountRef.current) accountRef.current.value = ''
  }, [])

  const history = useInfiniteQuery({
    queryKey: ['nf', 'admin', 'earnings', 'withdrawals'],
    queryFn: ({ pageParam, signal }) => fetchCursor({ path: 'admin/earnings/withdrawals/', cursor: pageParam, page_size: 20, signal }),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !id,
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  })
  const historyRows = history.data?.pages.flatMap((page) => page.results) || []

  const recovery = useQuery({
    queryKey: ['nf', 'admin', 'earnings', 'withdrawals', 'recovery', recoveryValues],
    queryFn: ({ signal }) => listWithdrawals({ page_size: 100 }, { signal }),
    enabled: Boolean(recoveryValues) && createTarget.status === 'confirming',
    refetchInterval: (query) => query.state.status !== 'error' && document.visibilityState === 'visible' ? 5_000 : false,
  })

  useEffect(() => {
    if (!recoveryValues) return
    const data = recovery.data
    const rows = Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : []
    const found = rows.find((row) => {
      const beneficiary = row?.beneficiary?.id ?? row?.beneficiary_id
      const created = Date.parse(row?.created_at || '')
      return Number(row?.amount_kobo) === recoveryValues.amount_kobo
        && String(beneficiary) === String(recoveryValues.beneficiary_id)
        && Number.isFinite(created)
        && created >= startedAt.current - 60_000
    })
    if (found?.id != null) {
      setRecoveryValues(null)
      navigate(`/admin/earnings/withdrawals/${encodeURIComponent(String(found.id))}`, { replace: true })
    }
  }, [recovery.data, recoveryValues, navigate])

  const detail = useQuery({
    queryKey: ['nf', 'admin', 'earnings', 'withdrawals', id],
    queryFn: ({ signal }) => getWithdrawal(id, { signal }),
    enabled: Boolean(id),
    refetchInterval: (query) => query.state.data?.state && !FINAL.has(query.state.data.state) && document.visibilityState === 'visible' ? 5_000 : false,
    refetchOnWindowFocus: true,
  })

  async function provision(e) {
    e.preventDefault()
    if (!bankCode || !/^\d{10}$/.test(accountNumber) || !stepUp) return
    const result = await addTarget.submit({ bank_code: bankCode, account_number: accountNumber, step_up_password: stepUp })
    setStepUp('')
    if (accountRef.current) accountRef.current.value = ''
    setAccountNumber('')
    if (result.ok) {
      setBankCode('')
      await queryClient.invalidateQueries({ queryKey: ['nf', 'admin', 'earnings', 'beneficiaries'] })
      toast.success('Beneficiary provisioning was accepted by the server.')
    }
  }

  async function submitWithdrawal(e) {
    e.preventDefault()
    const amount = parseNairaToKobo(amountText, { min: 1 })
    if (!selectedBeneficiary || amount.kobo === null || !stepUp) return
    setConfirmOpen(true)
  }

  async function confirmWithdrawal() {
    const amount = parseNairaToKobo(amountText, { min: 1 })
    if (!selectedBeneficiary || amount.kobo === null || !stepUp) return
    setConfirmOpen(false)
    const values = { beneficiary_id: Number(selectedBeneficiary.id), amount_kobo: amount.kobo, step_up_password: stepUp }
    startedAt.current = Date.now()
    const result = await createTarget.submit(values)
    setStepUp('')
    if (result.ok) {
      setRecoveryValues(null)
      await queryClient.invalidateQueries({ queryKey: ['nf', 'admin'] })
      navigate(`/admin/earnings/withdrawals/${encodeURIComponent(String(result.data.id))}`)
    } else if (result.error?.isUnknownOutcome) {
      setRecoveryValues({ beneficiary_id: values.beneficiary_id, amount_kobo: values.amount_kobo })
    }
  }

  async function decide(e) {
    e.preventDefault()
    if (!id || !actionPassword || (operation === 'reject' && !reason.trim())) return
    setActionError(null)
    try {
      const body = operation === 'approve' ? { step_up_password: actionPassword } : { step_up_password: actionPassword, reason: reason.trim() }
      const updated = operation === 'approve'
        ? await approveWithdrawal(id, body)
        : await rejectWithdrawal(id, body)
      setActionPassword('')
      setReason('')
      setOperation(null)
      queryClient.setQueryData(['nf', 'admin', 'earnings', 'withdrawals', id], updated)
      toast.success('The backend accepted the withdrawal decision.')
    } catch (error) {
      setActionPassword('')
      setActionError(error)
    }
  }

  if (id) {
    const withdrawal = detail.data
    const creator = withdrawal?.created_by_id ?? withdrawal?.created_by?.id ?? withdrawal?.creator_id
    const ownRequest = creator != null && String(creator) === String(user?.id)
    const noQueueNotice = 'The backend only lists an administrator’s own withdrawals, so it does not provide a queue of another administrator’s requests.'
    return (
      <div className="relative mx-auto max-w-[960px] space-y-6">
        <HeaderWash />
        <PageHeader icon={Landmark} title="Admin withdrawal" subtitle="Status and amounts come from the backend." />
        <Card aria-live="polite">
          {detail.isPending ? <Skeleton className="h-28 w-full" /> : detail.isError ? <ErrorState error={detail.error} title="Couldn't load this withdrawal" onRetry={() => detail.refetch()} retrying={detail.isFetching} /> : withdrawal ? (
            <>
              <p className="text-xl font-extrabold">{stateLabel(withdrawal.state)}</p>
              <dl className="mt-4 divide-y divide-slate-100">
                <Info label="Amount" value={formatNaira(withdrawal.amount_kobo)} />
                <Info label="Fee" value={formatNaira(withdrawal.fee_kobo)} />
                <Info label="Total debit" value={formatNaira(withdrawal.total_debit_kobo)} />
                <Info label="Provider reference" value={withdrawal.provider_reference || '—'} />
                <Info label="Created" value={withdrawal.created_at || '—'} />
                <Info label="Completed" value={withdrawal.completed_at || '—'} />
              </dl>
              {!FINAL.has(withdrawal.state) && <p className="mt-4 text-sm text-ink-500">Checking for a status update while this page is open.</p>}
              <p role="note" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{noQueueNotice}</p>
              {!ownRequest && creator != null && ['pending_approval', 'needs_review'].includes(withdrawal.state) && (
                <div className="mt-5 flex gap-3">
                  <Button onClick={() => setOperation('approve')}>Approve</Button>
                  <Button variant="danger" onClick={() => setOperation('reject')}>Reject</Button>
                </div>
              )}
              {ownRequest && <p className="mt-3 text-sm text-ink-500">You cannot approve or reject your own withdrawal.</p>}
            </>
          ) : null}
          <Button className="mt-5" variant="outline" onClick={() => navigate('/admin/earnings/withdrawals')}>Back to earnings withdrawals</Button>
        </Card>
        <Modal open={Boolean(operation)} onClose={() => { setOperation(null); setActionPassword(''); setReason('') }} title={operation === 'approve' ? 'Approve withdrawal' : 'Reject withdrawal'} description="A second administrator must make this decision.">
          <form className="space-y-4" onSubmit={decide}>
            <Field label="Step-up password" required>
              {(props) => <input {...props} className="field w-full" type="password" autoComplete="current-password" value={actionPassword} onChange={(e) => setActionPassword(e.target.value)} />}
            </Field>
            {operation === 'reject' && <Field label="Reason" required>
              {(props) => <textarea {...props} className="field min-h-24 w-full" value={reason} onChange={(e) => setReason(e.target.value)} />}
            </Field>}
            {actionError && <p role="alert" className="text-sm text-red-700">{actionError.status === 403 ? 'This action is not permitted. A withdrawal must be decided by a second administrator.' : actionError.serverMessage || 'The decision could not be completed.'}</p>}
            <div className="flex justify-end gap-3"><Button variant="outline" onClick={() => setOperation(null)}>Cancel</Button><Button type="submit" disabled={!actionPassword || (operation === 'reject' && !reason.trim())}>Confirm {operation}</Button></div>
          </form>
        </Modal>
      </div>
    )
  }

  const addError = addTarget.error
  const createError = createTarget.error
  const stepUnavailable = (error) => error && (error.status === 403 || error.status === 501 || /step.?up|not configured|not enabled/i.test(error.serverMessage || ''))
  const available = summary.data?.available_kobo
  const amount = parseNairaToKobo(amountText, { min: 1, max: Number.isSafeInteger(available) ? available : undefined })

  return (
    <div className="relative mx-auto max-w-[1280px] space-y-6">
      <HeaderWash />
      <PageHeader icon={Landmark} title="Earnings withdrawals" subtitle="Withdrawals use server-side approval and step-up controls." />
      <p role="note" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Admin payout actions may be unavailable until step-up and dual-approval settings are configured by the backend.</p>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-extrabold">Add earnings beneficiary</h2>
          {banks.isPending ? <Skeleton className="mt-4 h-20 w-full" /> : banks.isError ? <ErrorState error={banks.error} title="Bank list unavailable" onRetry={() => banks.refetch()} retrying={banks.isFetching} /> : (
            <form className="mt-4 space-y-4" onSubmit={provision} autoComplete="off">
              <Field label="Bank" required error={addError?.fields?.bank_code}>
                {(props) => <select {...props} className="field w-full" value={bankCode} onChange={(e) => setBankCode(e.target.value)}><option value="">Choose a bank</option>{rowsOf(banks.data).map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</select>}
              </Field>
              <Field label="Account number" required hint="10 digits; this app will not save the number." error={accountNumber && !/^\d{10}$/.test(accountNumber) ? 'Enter exactly 10 digits.' : addError?.fields?.account_number}>
                {(props) => <input {...props} ref={accountRef} className="field w-full" inputMode="numeric" maxLength={10} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))} />}
              </Field>
              <Field label="Step-up password" required error={addError?.fields?.step_up_password}>
                {(props) => <input {...props} className="field w-full" type="password" autoComplete="current-password" value={stepUp} onChange={(e) => setStepUp(e.target.value)} />}
              </Field>
              {addError && <p role="alert" className="text-sm text-red-700">{stepUnavailable(addError) ? 'Admin payouts are not enabled on this server yet.' : addError.serverMessage || 'Could not add this beneficiary.'}</p>}
              <Button type="submit" disabled={!bankCode || !/^\d{10}$/.test(accountNumber) || !stepUp} loading={addTarget.isBusy} loadingText="Submitting…">Add beneficiary</Button>
            </form>
          )}
          {addTarget.result?.state && <p role="status" className="mt-3 text-sm">Provision result: {str(addTarget.result.state).replace(/_/g, ' ')}.</p>}
        </Card>

        <Card>
          <h2 className="text-lg font-extrabold">Request withdrawal</h2>
          {summary.isPending ? <Skeleton className="mt-4 h-20 w-full" /> : summary.isError ? <ErrorState error={summary.error} title="Couldn't load available earnings" onRetry={() => summary.refetch()} retrying={summary.isFetching} /> : (
            <>
              <p className="mt-2 text-sm">Available: <strong>{formatNaira(available)}</strong></p>
              <form className="mt-4 space-y-4" onSubmit={submitWithdrawal} noValidate>
                <Field label="Active beneficiary" required error={createError?.fields?.beneficiary_id}>
                  {(props) => <select {...props} className="field w-full" value={beneficiaryId} onChange={(e) => setBeneficiaryId(e.target.value)}><option value="">Choose a beneficiary</option>{active.map((b) => <option key={b.id} value={b.id}>{b.account_name_masked || b.bank_name} · ••••{b.account_last4}</option>)}</select>}
                </Field>
                <MoneyInput label="Amount" value={amountText} max={Number.isSafeInteger(available) ? available : undefined} onChange={(value) => setAmountText(value)} showErrors={Boolean(amountText)} hint="Amount is in naira; the API receives integer kobo." />
                <Field label="Step-up password" required error={createError?.fields?.step_up_password}>
                  {(props) => <input {...props} className="field w-full" type="password" autoComplete="current-password" value={stepUp} onChange={(e) => setStepUp(e.target.value)} />}
                </Field>
                {createError && <p role="alert" className="text-sm text-red-700">{stepUnavailable(createError) ? 'Admin payouts are not enabled on this server yet.' : createError.serverMessage || 'Could not create the withdrawal.'}</p>}
                  {createTarget.status === 'confirming' && <p role="status" className="text-sm text-amber-900">Confirming this request with the server. Do not submit it again.</p>}
                  <Button type="submit" disabled={!beneficiaryId || amount.kobo === null || !stepUp || !active.length || createTarget.isBusy} loading={createTarget.isBusy} loadingText={createTarget.status === 'confirming' ? 'Confirming…' : 'Submitting…'}>Review withdrawal</Button>
              </form>
            </>
          )}
        </Card>
      </div>
      <Card>
        <h2 className="text-lg font-extrabold">Withdrawal history</h2>
        {history.isPending ? <Skeleton className="mt-4 h-24 w-full" /> : history.isError ? <ErrorState error={history.error} title="Couldn't load withdrawal history" onRetry={() => history.refetch()} retrying={history.isFetching} /> : historyRows.length ? (
          <>
            <ul className="mt-3 divide-y divide-slate-100">{historyRows.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span>{stateLabel(row.state)} · {row.created_at || '—'}</span><strong>{formatNaira(row.amount_kobo)}</strong><Button variant="outline" onClick={() => navigate(`/admin/earnings/withdrawals/${encodeURIComponent(String(row.id))}`)}>View</Button></li>)}</ul>
            {history.hasNextPage && <Button variant="outline" onClick={() => history.fetchNextPage()} loading={history.isFetchingNextPage}>Load more</Button>}
          </>
        ) : <EmptyState icon={Landmark} title="No admin withdrawals" description="Your withdrawal history will appear here." />}
      </Card>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Confirm earnings withdrawal" description="The server performs the authoritative balance and approval checks.">
        <p>Withdraw <strong>{formatNaira(amount.kobo)}</strong> to <strong>{selectedBeneficiary?.account_name_masked || selectedBeneficiary?.bank_name}</strong>?</p>
        <Field label="Step-up password" required>
          {(props) => <input {...props} className="field w-full" type="password" autoComplete="current-password" value={stepUp} onChange={(e) => setStepUp(e.target.value)} />}
        </Field>
        {createError && <p role="alert" className="mt-2 text-sm text-red-700">{stepUnavailable(createError) ? 'Admin payouts are not enabled on this server yet.' : createError.serverMessage}</p>}
        <div className="mt-5 flex justify-end gap-3"><Button variant="outline" onClick={() => setConfirmOpen(false)}>Cancel</Button><Button onClick={confirmWithdrawal} disabled={!stepUp || createTarget.isBusy} loading={createTarget.isBusy}>Submit request</Button></div>
      </Modal>
    </div>
  )
}

function Info({ label, value }) {
  return <div className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr]"><dt className="text-sm text-ink-500">{label}</dt><dd className="break-words font-semibold">{value || '—'}</dd></div>
}
