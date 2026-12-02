import { notAvailable } from './unavailable.js'

// No media signing or upload endpoint exists. Callers are removed in Part 38.
export const signUpload = notAvailable('File uploads')
