import Modal from '../ui/Modal.jsx'
import Button from '../ui/Button.jsx'

/** Shown when a refresh fails mid-session. Not dismissible: the only way forward is to sign in again. */
export default function SessionExpiredModal({ open, onSignIn }) {
  return (
    <Modal
      open={open}
      dismissible={false}
      role="alertdialog"
      title="Your session has expired"
      description="For your security we signed you out. Sign in again and we will take you back to where you were."
      footer={<Button onClick={onSignIn}>Sign in again</Button>}
    >
      <p className="text-sm text-ink-700">Anything you had not submitted was not saved.</p>
    </Modal>
  )
}
