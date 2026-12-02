import { useState } from 'react'
import { Plus, Store } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button } from '../components/ui/index.js'
import { StoreFormModal, StoresList } from '../features/merchant/StoreBlocks.jsx'
import { useStores } from '../features/merchant/useMerchantData.js'

/** Merchant store management: list, add and edit. Every change goes through the backend (which audits it). */
export default function Stores() {
  const query = useStores()
  const [editing, setEditing] = useState(null) // null = closed, 'new' = create, store object = edit
  const open = editing !== null
  const canAdd = !query.isPending && !query.unavailable && !(query.isError && query.stores.length === 0)

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-3xl space-y-6">
        <HeaderWash />
        <PageHeader icon={Store} title="Stores" subtitle="The places where your business takes payments.">
          {canAdd && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden="true" /> Add store</Button>}
        </PageHeader>
        <StoresList query={query} onAdd={() => setEditing('new')} onEdit={(s) => setEditing(s)} />
        <StoreFormModal open={open} store={editing && editing !== 'new' ? editing : null} onClose={() => setEditing(null)} />
      </div>
    </DashboardLayout>
  )
}
