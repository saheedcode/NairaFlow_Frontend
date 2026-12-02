# Profile, Settings, Notifications, Part 14

Routes (inside the signed-in shell): `/dashboard/profile`, `/dashboard/settings` (`?tab=account|security|privacy|notifications|devices`), `/dashboard/notifications`.

## Files
- `src/features/account/adapters.js`: every backend field guess (user, notification, session, preference shapes), validation (name, Nigerian phone, PIN), `isUnsupportedError`, relative time.
- `src/features/account/useAccountData.js`: `useProfile`, `useUpdateProfile`, `useAvatarUpload`, `usePreferences`, `useSessions`, `usePin`, `useNotificationFeed`, `useNotificationActions`.
- `src/features/account/ProfileBlocks.jsx`, `SettingsBlocks.jsx`: the cards. Pages (`pages/Profile.jsx`, `Settings.jsx`, `Notifications.jsx`) only compose them.
- `src/components/ui/Avatar.jsx`: photo, or initials when there is none / it fails to load.
- `src/lib/api/auth.js`, `endpoints.js`: new calls and paths.

## Behaviour
- **Profile**: data comes from `auth/me/` (name, email, phone), `wallet/` and `kyc/status/` (tier, limits, wallet number) and `transactions/` (activity). Fields the backend does not return are left out, not invented. Email is read-only (no backend support), with a link to support.
- **Edit**: validates name and Nigerian phone, sends only changed fields (`PATCH auth/me/ { full_name?, phone? }`, phone as `+234...`), maps server field errors (`phone_number` -> phone), warns that a changed number needs verifying again, then re-reads `auth/me/` so the menu and KYC screens show what was saved.
- **Avatar**: JPG/PNG up to 2 MB checked in the browser -> `POST media/sign/ { purpose: 'avatar' }` -> upload to Cloudinary (progress) -> `PATCH auth/me/ { avatar_public_id }` -> re-read the user. The preview shows at once and is rolled back on failure. If only the save failed, "Try again" re-saves the already-uploaded file.
- **Change password**: current / new / confirm, strength meter, `POST auth/change-password/ { current_password, new_password }`. Wrong current password shows on that field. Fields are cleared on success and on unmount.
- **Optional features** (hidden unless the endpoint answers; 404/405/501 or `not_implemented` = "backend does not have it"):
  - Transaction PIN: `GET/POST auth/pin/`.
  - Notification and sign-in switches: `GET/PATCH auth/preferences/`. Only keys the backend returns as booleans are shown (`email_notifications`, `push_notifications`, `sms_notifications`, `login_alerts`, `transaction_alerts`, `security_alerts`, `promotions`, `system_updates`). A switch applies at once and rolls back with an error toast if saving fails.
  - Devices: `GET auth/sessions/`, `DELETE auth/sessions/<id>/`, `POST auth/sessions/logout-others/` (confirm dialog).
- **Privacy**: the hide-balance switch is real (the dashboard's per-device setting). Language/theme/currency, 2FA, deactivate/delete and statement export have no backend and are not shown.
- **Notifications**: `GET notifications/?type=&cursor=&limit=20`, "Load more", refresh every 45s while visible and on focus. Opening an unread item calls `POST notifications/<id>/read/`; "Mark all read" calls `POST notifications/read-all/`. Both update the list at once, roll back on failure, then refetch every `['nf','notifications']` query, so the sidebar badge matches the backend. A notification links to its transaction (`data.transaction_reference`) or to a same-app `/dashboard/...` path; any other link is ignored.

## Assumed contract (change in `endpoints.js` / `adapters.js`)
- `auth/me/` user: `id, email, phone, full_name, role` (nothing else; no verification flags or avatar).
- Notification: `{ id, type, title, body, created_at, is_read (or read / unread / read_at), data?: { transaction_reference? }, link? }`; list: `{ results, next_cursor | next, unread_count? }`. Types are folded into transaction / security / promotion / system.
- Sessions: `{ id, device | user_agent, location?, last_active?, current? }`. PIN: 4 digits (`PIN_LENGTH` in `adapters.js`).

## Manual test
1. Profile: edit the name (saved), enter `123` as the phone (error), enter a new valid number (re-verification notice, saved as `+234...`).
2. Avatar: pick a PNG (preview, progress, "Profile photo updated"), a PDF (rejected), a 3 MB image (rejected). Turn the network off mid-upload: the old photo returns and "Try again" works.
3. Settings > Security: wrong current password (error on that field), mismatched confirm, then a valid change. With a backend that lacks PIN/devices/preferences, those sections must not appear.
4. Notifications: open an unread item (count drops in the sidebar), "Mark all read", filter by Security, "Load more".
