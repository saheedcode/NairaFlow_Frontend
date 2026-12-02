# Testing

## Automated checks

```sh
npm run lint
npm run test:run
npm run build
npm run check:contract
```

Vitest uses MSW for API calls. Do not point tests or browser money-flow tests at a real backend.

## Manual checks

1. **Authentication:** register with a Nigerian phone number, sign out, sign in with email/password, request a password reset, and submit a mocked or controlled reset link. Confirm that tokens are not restored after a full page reload.
2. **Wallet:** check the wallet summary, limits, KYC status, recent activity and transaction list. Try the statement preview with a valid range and download only a backend-provided CSV.
3. **Bank withdrawal:** use a backend sandbox/test account only. Add a beneficiary, wait for the compliance status to become active, request a quote and submit only when the environment is explicitly approved for a test payout. Check status and history against the backend.
4. **Admin earnings:** confirm the five summary values. Attempt beneficiary/withdrawal actions only in a configured test environment; if step-up/dual approval is unavailable, the UI must say so.
5. **Compliance:** review a known test beneficiary ID; note that the backend does not currently expose a pending-review list.
6. **Unsupported routes:** verify each disabled feature displays Coming Soon and sends no API request.

Never submit a real financial transaction during routine development validation. Use browser devtools only with synthetic test accounts and do not copy credentials, account numbers, reset links or tokens into logs or issue reports.
