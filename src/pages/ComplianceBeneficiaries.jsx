import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, ErrorState, Field, Modal } from '../components/ui/index.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { reviewBeneficiary } from '../lib/api/banks.js'

export default function ComplianceBeneficiaries() {
  usePageTitle('Beneficiary review')
  const [id, setId] = useState('')
  const [decision, setDecision] = useState('')
  const [reason, setReason] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [notice, setNotice] = useState('')
  const review = useMutation({ mutationFn: ({ beneficiaryId, body }) => reviewBeneficiary(beneficiaryId, body) })

  function submit(e) {
    e.preventDefault()
    if (!/^\d+$/.test(id) || !decision || !reason.trim()) return
    setConfirm(true)
  }

  async function confirmReview() {
    try {
      const result = await review.mutateAsync({ beneficiaryId: id, body: { decision, reason: reason.trim() } })
      setConfirm(false)
      setNotice(`Beneficiary ${result?.status || decision.replace(/_/g, ' ')}.`)
      setId('')
      setDecision('')
      setReason('')
    } catch {
      setConfirm(false)
    }
  }

  const errorText = review.error?.status === 400
    ? 'Customer beneficiary approval requires verified KYC.'
    : review.error?.status === 403
      ? 'You do not have permission to review this beneficiary.'
      : review.error?.status === 404
        ? 'Beneficiary not found.'
        : review.error?.message

  return (
    <div className="relative mx-auto max-w-[900px] space-y-6">
      <HeaderWash />
      <PageHeader icon={ShieldCheck} title="Beneficiary review" subtitle="Compliance can review a beneficiary by its identifier." />
      <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">A pending-review queue needs a backend list endpoint. No customer list is available here.</p>
      <Card>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <Field label="Beneficiary ID" required error={review.error?.fields?.beneficiary_id}>
            {(props) => <input {...props} className="field w-full" inputMode="numeric" value={id} onChange={(e) => setId(e.target.value.replace(/\D/g, ''))} />}
          </Field>
          <Field label="Decision" required error={review.error?.fields?.decision}>
            {(props) => <select {...props} className="field w-full" value={decision} onChange={(e) => setDecision(e.target.value)}><option value="">Choose a decision</option><option value="active">Approve</option><option value="rejected">Reject</option></select>}
          </Field>
          <Field label="Reason" required error={review.error?.fields?.reason}>
            {(props) => <textarea {...props} className="field min-h-24 w-full" value={reason} onChange={(e) => setReason(e.target.value)} />}
          </Field>
          {review.error && <ErrorState error={review.error} title={errorText || 'Could not review this beneficiary'} />}
          {notice && <p role="status" className="text-sm text-brand-700">{notice}</p>}
          <Button type="submit" disabled={!/^\d+$/.test(id) || !decision || !reason.trim()}>Review beneficiary</Button>
        </form>
      </Card>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Confirm beneficiary review" description="This operation is recorded by the backend.">
        <p>Apply <strong>{decision}</strong> to beneficiary <strong>{id}</strong>?</p>
        <p className="mt-2 text-sm text-ink-500">{reason}</p>
        <div className="mt-5 flex justify-end gap-3"><Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button><Button onClick={confirmReview} disabled={review.isPending} loading={review.isPending} loadingText="Submitting…">Confirm review</Button></div>
      </Modal>
    </div>
  )
}
