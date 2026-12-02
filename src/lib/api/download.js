import { request } from './client.js'

/**
 * Pull a safe filename out of a Content-Disposition header, or null. Handles `filename*=UTF-8''...` and `filename="..."`.
 * The result never contains a path, control characters or characters Windows forbids.
 */
export function filenameFromDisposition(header) {
  if (!header || typeof header !== 'string') return null
  let raw = null
  const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/i.exec(header)
  if (star) {
    try {
      raw = decodeURIComponent(star[1].trim())
    } catch {
      raw = null
    }
  }
  if (!raw) {
    const plain = /filename\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]+))/i.exec(header)
    if (plain) raw = (plain[1] ?? plain[2] ?? '').replace(/\\(.)/g, '$1').trim()
  }
  if (!raw) return null
  const base = raw.split(/[\\/]/).pop()
  const cleaned = base
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '')
    .replace(/^[.\s]+|[\s]+$/g, '')
    .slice(0, 120)
  return cleaned || null
}

/**
 * Authenticated, refresh-aware file download (e.g. wallet/statement/?export=csv).
 * The Blob is exactly what the server sent: no content sniffing, no re-encoding, no post-processing.
 * @param {string} path  relative to the API base
 * @param {object} [params] query string
 * @param {{ fallbackName?: string, signal?: AbortSignal }} [opts]
 * @returns {Promise<{ blob: Blob, filename: string }>}
 */
export async function download(path, params, { fallbackName = 'download', signal } = {}) {
  const { data: blob, headers } = await request(path, {
    params,
    signal,
    as: 'blob',
    accept: '*/*',
    etag: false,
    retries: 0,
    withMeta: true,
  })
  // Cross-origin note: the browser only exposes Content-Disposition if the backend lists it in Access-Control-Expose-Headers.
  // Without it the header reads as null and the fallback name is used.
  return { blob, filename: filenameFromDisposition(headers.get('content-disposition')) || fallbackName }
}

/** Hand a Blob to the browser as a file download. Does nothing outside a browser. */
export function saveBlob(blob, filename) {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener noreferrer'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
