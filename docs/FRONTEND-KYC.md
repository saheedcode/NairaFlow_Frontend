# Verification (KYC), Part 13

Routes (all under the signed-in shell): `/dashboard/kyc` (hub), `/dashboard/kyc/tier-1`, `/tier-2`, `/tier-3`, `/business` (merchants only), `/dashboard/kyc/next` (redirects to whichever step is needed).

## Files
- `src/pages/Kyc.jsx`: hub + step pages.
- `src/features/kyc/adapters.js`: every backend field guess, tier-state logic, input rules (11 digits, address, CAC/TIN).
- `src/features/kyc/useKycData.js`: `useKycHub` (polls every 20s only while a review is pending), `useFileUpload` (sign -> Cloudinary -> public_id), `useRefreshKyc`.
- `src/features/kyc/KycBlocks.jsx` (stepper, tier cards, business card), `KycForms.jsx` (Tier 1/2/3 + business), `UploadBlocks.jsx` (document upload, selfie camera).
- `src/lib/upload.js`: file checks and the Cloudinary uploader (XHR for progress).
- `src/lib/api/kyc.js`, `endpoints.js`: submit calls (paths marked `(assumed)`).

## Behaviour
- **Tier 1**: shows name and phone from the profile (edit via Profile), selfie via `getUserMedia` or file upload, preview/retake, type (JPG/PNG) and size (5 MB) checks, upload to Cloudinary, then `POST kyc/selfie/ { selfie_public_id }`.
- **Tier 2**: BVN or NIN (masked, digits only, 11 digits, no checksum), consent checkbox with plain-language text, optional OTP step, outcomes: verified / pending review / name mismatch / attempt limit. The number is cleared as soon as the backend answers and on unmount, is never logged, stored, or echoed.
- **Tier 3**: address, proof of address and government ID (JPG/PNG/PDF, 5 MB), "Under review" with submit time, rejection reason with "Fix and resubmit". Editing is blocked while under review.
- **Merchant**: business name, CAC, TIN, CAC document, director BVN/NIN, with the same review states.
- Submissions use the idempotent hook (one key per intent, reused on retry). Nothing says "Verified" unless the backend's status says so; unknown statuses show "Under review".
- Limit errors elsewhere already link to `/dashboard/kyc`, where the hub's Continue button opens the next step. `/dashboard/kyc/next` goes straight there.

## Assumed contract (change in `endpoints.js` / `adapters.js`)
- `GET kyc/status/` -> `{ tier, status, limits?, tiers?: [{tier, limits}], submissions?: { selfie|identity|documents|business: { status, submitted_at, rejection_reason } } }`
- `POST media/sign/ { purpose }` -> `{ cloud_name, api_key, timestamp, signature, type: 'private', folder?, upload_url? }`; every field except `cloud_name`/`upload_url`/`resource_type` is sent to Cloudinary unchanged. Uploads to any non-`*.cloudinary.com` https host are refused.
- `POST kyc/selfie/`, `kyc/identity/` (-> `{status: otp_required|verified|pending|mismatch, otp_reference?}`), `kyc/identity/verify-otp/`, `kyc/documents/`, `kyc/business/`.
- Error codes: `kyc_mismatch`, `kyc_attempts_exceeded` (or `rate_limited`), `invalid_otp`, `upload_failed`.

## Manual test
1. Sign in as a Tier 0/1 user, open Verification: stepper and limits match `kyc/status/`.
2. Tier 1: allow the camera, take a photo, retake once, submit. Deny the camera: the upload fallback appears.
3. Tier 2: enter 10 digits (error), 11 digits without consent (error), then valid. Confirm the field is empty afterwards.
4. Tier 3: upload a `.txt` (rejected in the browser), a PDF and a PNG, submit, see "Under review".
