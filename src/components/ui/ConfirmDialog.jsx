import Modal from './Modal.jsx'
import Button from './Button.jsx'

/** Confirm/cancel dialog. While `loading`, it cannot be dismissed. */
export default function ConfirmDialog({ open, title, description, children, confirmLabel = 'Confirm', cancelLabel = 'Cancel', onConfirm, onCancel, loading = false, destructive = false, confirmDisabled = false }) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      description={description}
      dismissible={!loading}
      role="alertdialog"
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={loading}>{cancelLabel}</Button>
          <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm} loading={loading} disabled={confirmDisabled}>{confirmLabel}</Button>
        </>
      }
    >
      {children}
    </Modal>
  )
}
