// Direct-to-Cloudinary uploads using the backend-signed payload from media/sign/ (private type).
// The file never passes through our API; only the resulting public_id is sent to it. No secrets live here:
// the signature, api key and cloud name all come from the backend.
import { ApiError } from './api/errors.js'

export const MB = 1024 * 1024
export const IMAGE_TYPES = ['image/jpeg', 'image/png']
export const DOC_TYPES = ['image/jpeg', 'image/png', 'application/pdf']

const KNOWN_SKIP = new Set(['cloud_name', 'upload_url', 'resource_type', 'params', 'url'])

/**
 * Client-side file checks (the backend/Cloudinary re-check). Returns an error string or null.
 * @param {File|Blob|null} file @param {{ types?: string[], maxBytes?: number }} rules
 */
export function checkFile(file, { types = DOC_TYPES, maxBytes = 5 * MB } = {}) {
  if (!file) return 'Choose a file to continue.'
  if (!file.size) return 'That file is empty.'
  if (!types.includes(file.type)) {
    const names = types.map((t) => t.split('/')[1].replace('jpeg', 'JPG').toUpperCase()).join(', ')
    return `Unsupported file type. Use ${names}.`
  }
  if (file.size > maxBytes) return `That file is too large. The limit is ${Math.round(maxBytes / MB)} MB.`
  return null
}

/** Where to POST: an explicit https Cloudinary URL from the backend, else built from cloud_name. Anything else is refused. */
export function uploadUrlFrom(payload) {
  const explicit = payload?.upload_url || payload?.url
  const url = explicit || (payload?.cloud_name ? `https://api.cloudinary.com/v1_1/${encodeURIComponent(payload.cloud_name)}/${payload.resource_type || 'auto'}/upload` : '')
  try {
    const u = new URL(url)
    if (u.protocol === 'https:' && (u.hostname === 'cloudinary.com' || u.hostname.endsWith('.cloudinary.com'))) return u.toString()
  } catch {
    /* fall through */
  }
  return null
}

/** Signed fields exactly as the backend returned them (the signature covers them, so none may be added or altered). */
export function buildUploadForm(file, payload) {
  const form = new FormData()
  const signed = payload?.params && typeof payload.params === 'object' ? payload.params : payload || {}
  for (const [k, v] of Object.entries(signed)) {
    if (KNOWN_SKIP.has(k) || v === undefined || v === null || typeof v === 'object') continue
    form.append(k, String(v))
  }
  form.append('file', file)
  return form
}

/**
 * Upload with progress. Resolves { publicId, bytes, format, resourceType, type }; rejects ApiError(code 'upload_failed').
 * @param {File|Blob} file @param {object} payload from media/sign/
 * @param {{ onProgress?: (pct:number)=>void, signal?: AbortSignal }} [opts]
 */
export function uploadToCloudinary(file, payload, { onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    const url = uploadUrlFrom(payload)
    if (!url) return reject(new ApiError({ status: 0, code: 'upload_failed', serverMessage: 'Upload target not allowed' }))
    const xhr = new XMLHttpRequest()
    const fail = (why) => reject(new ApiError({ status: xhr.status || 0, code: 'upload_failed', serverMessage: why }))
    xhr.open('POST', url)
    xhr.responseType = 'json'
    xhr.timeout = 90_000
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)))
    }
    xhr.onload = () => {
      const body = xhr.response
      if (xhr.status >= 200 && xhr.status < 300 && body?.public_id) {
        onProgress?.(100)
        resolve({ publicId: body.public_id, bytes: body.bytes, format: body.format, resourceType: body.resource_type, type: body.type })
      } else fail(body?.error?.message || 'Upload rejected')
    }
    xhr.onerror = () => fail('Network error')
    xhr.ontimeout = () => fail('Timed out')
    xhr.onabort = () => reject(new DOMException('Aborted', 'AbortError'))
    if (signal) {
      if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'))
      signal.addEventListener('abort', () => xhr.abort(), { once: true })
    }
    xhr.send(buildUploadForm(file, payload))
  })
}
