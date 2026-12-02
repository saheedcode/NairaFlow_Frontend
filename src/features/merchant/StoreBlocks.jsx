import { useEffect, useRef, useState } from 'react'
import { MapPin, Pencil, Phone, Plus, Store } from 'lucide-react'
import { Card } from '../../components/dashboard/ui.jsx'
import { Button, EmptyState, ErrorState, Input, Modal, Skeleton, useToast } from '../../components/ui/index.js'
import { getErrorMessage } from '../../lib/errorMessages.js'
import { formatLagosDateTime } from '../../lib/dates.js'
import { EMPTY_STORE_FORM, STORE_NAME_MAX, addressLine, mapStoreServerErrors, storeErrors, storeToForm } from './adapters.js'
import { useCreateStore, useUpdateStore } from './useMerchantData.js'

// ---------- list ----------
export function StoresSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading stores">
      {[0, 1, 2].map((i) => (
        <Card key={i} aria-busy="true">
          <div className="flex items-center gap-4"><Skeleton className="h-12 w-12 rounded-2xl" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-2/3" /></div></div>
        </Card>
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  )
}

export function StoreRow({ store, onEdit }) {
  return (
    <li data-testid="store-row">
      <Card className="!p-4 sm:!p-5">
        <div className="flex items-start gap-4">
          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${store.active ? 'bg-brand-100 text-brand-600' : 'bg-slate-100 text-ink-500'}`}><Store className="h-6 w-6" aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-extrabold text-royal-900">{store.name}</h2>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${store.active ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-ink-700'}`}>{store.active ? 'Active' : 'Inactive'}</span>
            </div>
            {addressLine(store) && <p className="mt-1 flex items-start gap-1.5 text-sm text-ink-700"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-500" aria-hidden="true" /> <span className="min-w-0 break-words">{addressLine(store)}</span></p>}
            {store.phone && <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-700"><Phone className="h-4 w-4 shrink-0 text-ink-500" aria-hidden="true" /> {store.phone}</p>}
            {store.createdAt && <p className="mt-1 text-xs text-ink-500">Added {formatLagosDateTime(store.createdAt)}</p>}
          </div>
          <Button variant="outline" onClick={() => onEdit(store)} aria-label={`Edit ${store.name}`} className="!px-3.5 !py-2"><Pencil className="h-4 w-4" aria-hidden="true" /> Edit</Button>
        </div>
      </Card>
    </li>
  )
}

export function StoresList({ query, onAdd, onEdit }) {
  const { stores, isPending, isError, error, refetch, isFetching, unavailable } = query
  if (isPending) return <StoresSkeleton />
  if (unavailable) {
    return <Card><EmptyState icon={Store} title="Stores aren't available yet" description="Store management isn't switched on for your account yet. Nothing here can create or change a store." /></Card>
  }
  if (isError && stores.length === 0) return <Card><ErrorState error={error} title="Couldn't load your stores" onRetry={refetch} retrying={isFetching} /></Card>
  if (stores.length === 0) {
    return (
      <Card>
        <EmptyState icon={Store} title="No stores yet" description="Add your first store to start organising payments by location." action={<Button onClick={onAdd}><Plus className="h-4 w-4" aria-hidden="true" /> Add a store</Button>} />
      </Card>
    )
  }
  return (
    <>
      {isError && <p role="alert" className="mb-4 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900">We couldn't refresh your stores. Showing what we last loaded.</p>}
      <ul className="space-y-4" aria-label="Your stores">
        {stores.map((s) => <StoreRow key={s.id} store={s} onEdit={onEdit} />)}
      </ul>
    </>
  )
}

// ---------- create / edit ----------
const FIELD_ORDER = ['name', 'address', 'city', 'state', 'phone']

/**
 * Create (store = null) or edit a store. Validation runs on submit and clears per field as the merchant types; server
 * field errors are mapped onto the same inputs and anything the server says that has no input is shown in the alert.
 * Create uses the idempotent submit hook: a timeout is "confirming", never "failed", and a retry reuses the same key.
 */
function StoreForm({ store, onDone, onClose }) {
  const editing = Boolean(store)
  const toast = useToast()
  const create = useCreateStore()
  const update = useUpdateStore()
  const [values, setValues] = useState(() => (store ? storeToForm(store) : EMPTY_STORE_FORM))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const alive = useRef(true)
  const sending = useRef(false) // second click / second Enter while a request is in flight
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const confirming = !editing && create.status === 'confirming'
  const busy = editing ? update.isPending : create.isBusy
  const set = (field) => (e) => {
    const value = field === 'active' ? e.target.checked : e.target.value
    setValues((v) => ({ ...v, [field]: value }))
    setErrors((er) => (er[field] ? { ...er, [field]: undefined } : er))
  }

  function applyServerError(error) {
    const { fieldErrors, extra } = mapStoreServerErrors(error)
    setErrors(fieldErrors)
    const general = Object.keys(fieldErrors).length && !extra.length && error.code === 'validation_error' ? '' : extra[0] || getErrorMessage(error)
    setFormError(general)
  }

  async function onSubmit(e) {
    e.preventDefault()
    if (busy || sending.current) return
    const found = storeErrors(values)
    setErrors(found)
    setFormError('')
    const bad = FIELD_ORDER.find((f) => found[f])
    if (bad) {
      e.currentTarget.elements[bad]?.focus()
      return
    }
    sending.current = true
    if (editing) {
      try {
        await update.mutateAsync({ id: store.id, values })
        toast.success('Store updated')
        onDone()
      } catch (error) {
        if (alive.current) applyServerError(error)
      } finally {
        sending.current = false
      }
      return
    }
    const res = await create.submit(values)
    sending.current = false
    if (!alive.current) return
    if (res.ok) {
      create.refresh()
      toast.success('Store created')
      onDone()
    } else if (res.confirming) {
      create.refresh() // the store may exist already: show the real list as soon as it does
    } else {
      applyServerError(res.error)
    }
  }

  const err = (f) => errors[f]
  return (
    <form id="store-form" noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={busy || undefined}>
      {confirming && (
        <p role="status" data-testid="store-confirming" className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          Confirming… We couldn't tell whether your store was saved. Please don't add it again: it will appear in your list if it went through.
        </p>
      )}
      {formError && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-800">{formError}</p>}
      <Input name="name" label="Store name" required value={values.name} onChange={set('name')} error={err('name')} maxLength={STORE_NAME_MAX + 20} autoComplete="off" disabled={busy || confirming} />
      <Input name="address" label="Address" required value={values.address} onChange={set('address')} error={err('address')} autoComplete="off" disabled={busy || confirming} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input name="city" label="City or town" required value={values.city} onChange={set('city')} error={err('city')} autoComplete="off" disabled={busy || confirming} />
        <Input name="state" label="State" required value={values.state} onChange={set('state')} error={err('state')} autoComplete="off" disabled={busy || confirming} />
      </div>
      <Input name="phone" label="Store phone (optional)" type="tel" inputMode="tel" value={values.phone} onChange={set('phone')} error={err('phone')} hint="A Nigerian number customers or staff can call." autoComplete="off" disabled={busy || confirming} />
      {editing && (
        <label className="flex items-start gap-3 rounded-2xl bg-slate-50 p-3.5 text-sm">
          <input type="checkbox" checked={values.active} onChange={set('active')} disabled={busy} className="mt-0.5 h-4 w-4" />
          <span><span className="block font-bold text-ink-700">Store is active</span><span className="block text-ink-500">Turn this off to stop using the store. You can switch it back on at any time.</span></span>
        </label>
      )}
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onClose} disabled={busy}>{confirming ? 'Close' : 'Cancel'}</Button>
        {!confirming && <Button type="submit" loading={busy} loadingText={editing ? 'Saving…' : 'Adding…'}>{editing ? 'Save changes' : 'Add store'}</Button>}
      </div>
    </form>
  )
}

/** Modal wrapper. The form is remounted for every open (and every store), so no values survive a close. */
export function StoreFormModal({ open, store, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title={store ? 'Edit store' : 'Add a store'} description={store ? 'Update this store\'s details.' : 'Tell us where you take payments.'}>
      <StoreForm key={store?.id || 'new'} store={store} onDone={onClose} onClose={onClose} />
    </Modal>
  )
}
