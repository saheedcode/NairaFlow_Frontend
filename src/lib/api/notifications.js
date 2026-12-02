import { notAvailable } from './unavailable.js'

// No notifications endpoints exist. Callers are removed in Parts 14 and 37.
export const listNotifications = notAvailable('Notifications')
export const markRead = notAvailable('Notifications')
export const markAllRead = notAvailable('Notifications')
