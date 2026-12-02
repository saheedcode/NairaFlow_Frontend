# Frontend primitives (Part 3)

## Money (`src/lib/money.js`)
Integer kobo everywhere; BigInt/strings internally, never floats.
```js
koboToNaira(1050050)          // "10,500.50"
formatNaira(1050050)          // "₦10,500.50"
formatCompact(250000000)      // "₦2.5M" (display only)
parseNairaToKobo('1,000.5')   // { kobo: 100050, error: null }
parseNairaToKobo('1.234')     // { kobo: null, error: 'too_many_decimals' }
parseNairaToKobo('50', { min: 10000, max: 50000000 })  // limits are kobo
```
Error codes: `empty invalid negative too_many_decimals zero too_small too_large` (messages in `MONEY_ERROR_MESSAGES`).
`naira(kobo, digits)` in `components/dashboard/ui.jsx` now takes KOBO. `nairaWhole(n)` is a temporary shim for pages that still hold whole-naira sample data; delete it as each page goes live (Parts 6-12).

## Idempotent submit (`src/hooks/useIdempotentSubmit.js`)
```jsx
const { submit, status, result, error, replayed, reset } = useIdempotentSubmit(
  (values, { idempotencyKey, withMeta }) => transfers.createTransfer(values, { idempotencyKey, withMeta })
)
const out = await submit({ amount_kobo, recipient })   // never throws: { ok, data|error, confirming? }
```
- One key per intent: reused for network error / timeout / 5xx / 408 / 429 / 409 `request_in_progress` (backoff, then "confirming").
- Rotates after success, after a final 4xx, or when the submitted values change. `reset()` gives a fresh key ("Send again"); do not offer it while `status === 'confirming'`.
- `status`: `idle | submitting | confirming | success | error`. `confirming` is NOT failure: show "Confirming..." and keep checking (the hook already retries the same key; the backend replays the original result, exposed as `replayed`).
- Double-click / double-Enter returns the in-flight promise.

## Polling (`src/hooks/useTransactionPolling.js`)
```jsx
const { transaction, status, phase, isTerminal, isSlow, restart } = useTransactionPolling(reference, { onTerminal: invalidate })
```
2s -> 5s -> 10s, stops at `successful | failed | reversed`, pauses on hidden tab, switches to `slow` after ~2 min ("still processing, we will notify you"). Errors while polling never become Failed.

## Data layer
`QueryClientProvider` and `ToastProvider` wrap the app in `main.jsx`. Keys: `src/lib/queryKeys.js`. Presets with window-focus refetch: `walletQuery()`, `notificationsQuery()`, `kycQuery()` in `src/lib/queries.js`. After a terminal money status call `useInvalidateAfterMoneyAction()()` (wallet, transactions, kyc, notifications).

## UI atoms (`src/components/ui`, import from `components/ui/index.js`)
`Button` (loading), `Field`/`Input` (label, hint, error, aria wiring), `MoneyInput` (digits + one decimal point, parsed kobo in `onChange(text, parsed)`), `Modal` (focus trap, Escape, focus return, scroll lock), `ConfirmDialog`, `Skeleton`/`SkeletonRows`, `EmptyState`, `ErrorState` (message + request id + Retry), `ToastProvider`/`useToast` (aria-live), `CopyButton` (Clipboard API + fallback), `StatusPill` (six statuses plus `pending`, text + icon).

```jsx
<MoneyInput label="Amount" value={amount} showErrors min={10000} max={wallet.balance_kobo}
  onChange={(text, { kobo, error }) => { setAmount(text); setKobo(kobo) }} />
<StatusPill status={tx.status} />
```
