import { useEffect, useRef, useState } from 'react'
import { Camera, FileUp, RefreshCw, RotateCcw, Trash2, TriangleAlert, CheckCircle2 } from 'lucide-react'
import { Button } from '../../components/ui/index.js'
import { getErrorMessage } from '../../lib/errorMessages.js'
import { checkFile, DOC_TYPES, IMAGE_TYPES, MB } from '../../lib/upload.js'

/** Object URL for a File, revoked on change/unmount so previews don't leak memory. */
function usePreviewUrl(file) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    if (!file || !file.type?.startsWith('image/') || typeof URL.createObjectURL !== 'function') {
      setUrl(null)
      return undefined
    }
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  return url
}

function Progress({ pct }) {
  return (
    <div className="mt-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Upload progress">
      <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} /></div>
      <p className="mt-1 text-xs text-ink-500">Uploading… {pct}%</p>
    </div>
  )
}

/**
 * One document. Validates type/size in the browser, uploads straight to Cloudinary on select, shows progress,
 * and lets the user retry or replace. `upload` is the object returned by useFileUpload().
 */
export function UploadField({ label, hint, upload, types = DOC_TYPES, maxBytes = 5 * MB, capture }) {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [localError, setLocalError] = useState('')
  const preview = usePreviewUrl(file)
  const accept = types.join(',')

  const choose = (f) => {
    const err = checkFile(f, { types, maxBytes })
    setLocalError(err || '')
    if (err) {
      setFile(null)
      upload.reset()
      return
    }
    setFile(f)
    upload.upload(f)
  }
  const clear = () => {
    setFile(null)
    setLocalError('')
    upload.reset()
    if (inputRef.current) inputRef.current.value = ''
  }
  const inputId = `${label.replace(/\W+/g, '-').toLowerCase()}-file`
  const failed = upload.status === 'error'

  return (
    <div>
      <label htmlFor={inputId} className="mb-2 block text-sm font-bold text-ink-700">{label} <span aria-hidden="true" className="text-red-600">*</span></label>
      <input ref={inputRef} id={inputId} type="file" accept={accept} capture={capture} className="sr-only" onChange={(e) => e.target.files?.[0] && choose(e.target.files[0])} aria-describedby={`${inputId}-hint`} />
      <div className="rounded-2xl border-2 border-dashed border-slate-200 p-4">
        {!file ? (
          <button type="button" onClick={() => inputRef.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-xl py-4 text-sm font-semibold text-brand-700 hover:bg-brand-50">
            <FileUp className="h-6 w-6" aria-hidden="true" /> Choose a file
          </button>
        ) : (
          <div className="flex items-start gap-3">
            {preview ? <img src={preview} alt={`Preview of ${label}`} className="h-16 w-16 shrink-0 rounded-lg object-cover" /> : <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-bold text-ink-500">PDF</span>}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-ink-700">{file.name || 'Selected file'}</p>
              <p className="text-xs text-ink-500">{(file.size / MB).toFixed(2)} MB</p>
              {upload.status === 'uploading' && <Progress pct={upload.progress} />}
              {upload.status === 'uploaded' && <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-brand-700" role="status"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Uploaded</p>}
              {failed && (
                <p className="mt-1 text-xs font-semibold text-red-600" role="alert">
                  {getErrorMessage(upload.error)}{' '}
                  <button type="button" className="inline-flex items-center gap-1 underline" onClick={() => upload.upload(file)}><RotateCcw className="h-3 w-3" aria-hidden="true" />Try again</button>
                </p>
              )}
            </div>
            <button type="button" onClick={clear} disabled={upload.status === 'uploading'} className="rounded-lg p-2 text-ink-500 hover:bg-slate-100 disabled:opacity-50" aria-label={`Remove ${label}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        )}
      </div>
      {localError ? <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{localError}</p> : <p id={`${inputId}-hint`} className="mt-1.5 text-xs text-ink-500">{hint}</p>}
    </div>
  )
}

/**
 * Selfie: live camera (getUserMedia) with a file-upload fallback, preview, retake.
 * Camera tracks are always stopped on capture, cancel and unmount.
 */
export function SelfieCapture({ upload }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const fileRef = useRef(null)
  const [cameraOn, setCameraOn] = useState(false)
  const [photo, setPhoto] = useState(null)
  const [error, setError] = useState('')
  const preview = usePreviewUrl(photo)
  const canCamera = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setCameraOn(false)
  }
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), [])
  useEffect(() => {
    if (cameraOn && videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current
  }, [cameraOn])

  const accept = (f) => {
    const err = checkFile(f, { types: IMAGE_TYPES, maxBytes: 5 * MB })
    setError(err || '')
    if (err) return
    setPhoto(f)
    upload.upload(f)
  }
  const startCamera = async () => {
    setError('')
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      setCameraOn(true)
    } catch (e) {
      setError(e?.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in your browser settings, or upload a photo instead.' : "We couldn't open your camera. You can upload a photo instead.")
    }
  }
  const snap = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = v.videoWidth
    canvas.height = v.videoHeight
    canvas.getContext('2d').drawImage(v, 0, 0)
    canvas.toBlob((blob) => {
      stopCamera()
      if (blob) accept(new File([blob], 'selfie.jpg', { type: 'image/jpeg' }))
    }, 'image/jpeg', 0.9)
  }
  const retake = () => {
    setPhoto(null)
    setError('')
    upload.reset()
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <div>
      <p className="mb-2 text-sm font-bold text-ink-700">Selfie <span aria-hidden="true" className="text-red-600">*</span></p>
      <div className="rounded-2xl border-2 border-dashed border-slate-200 p-4 text-center">
        {cameraOn ? (
          <div>
            <video ref={videoRef} autoPlay playsInline muted className="mx-auto aspect-square w-full max-w-xs rounded-2xl bg-slate-900 object-cover [transform:scaleX(-1)]" aria-label="Camera preview" />
            <div className="mt-3 flex justify-center gap-3">
              <Button onClick={snap}><Camera className="h-4 w-4" aria-hidden="true" /> Take photo</Button>
              <Button variant="outline" onClick={stopCamera}>Cancel</Button>
            </div>
          </div>
        ) : photo ? (
          <div>
            {preview && <img src={preview} alt="Your selfie preview" className="mx-auto aspect-square w-full max-w-xs rounded-2xl object-cover" />}
            {upload.status === 'uploading' && <Progress pct={upload.progress} />}
            {upload.status === 'uploaded' && <p className="mt-2 text-sm font-bold text-brand-700" role="status">Photo uploaded</p>}
            {upload.status === 'error' && (
              <p className="mt-2 text-sm font-semibold text-red-600" role="alert">
                {getErrorMessage(upload.error)} <button type="button" className="underline" onClick={() => upload.upload(photo)}>Try again</button>
              </p>
            )}
            <Button variant="outline" className="mt-3" onClick={retake} disabled={upload.status === 'uploading'}><RefreshCw className="h-4 w-4" aria-hidden="true" /> Retake</Button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-3 sm:flex-row sm:justify-center">
            {canCamera && <Button onClick={startCamera}><Camera className="h-4 w-4" aria-hidden="true" /> Use camera</Button>}
            <Button variant="outline" onClick={() => fileRef.current?.click()}><FileUp className="h-4 w-4" aria-hidden="true" /> Upload a photo</Button>
          </div>
        )}
        <input ref={fileRef} type="file" accept={IMAGE_TYPES.join(',')} capture="user" className="sr-only" aria-label="Upload a selfie photo" onChange={(e) => e.target.files?.[0] && accept(e.target.files[0])} />
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold text-red-600"><TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />{error}</p>
      ) : (
        <p className="mt-1.5 text-xs text-ink-500">Face the light, remove sunglasses and hats, and keep your whole face in the frame. JPG or PNG, up to 5 MB.</p>
      )}
    </div>
  )
}
