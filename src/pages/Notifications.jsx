import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeftRight, BarChart3, Bell, BellRing, CalendarDays, ChevronRight, Gift, Info, Mail, Circle, ShieldCheck, Settings, Smile } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, CardTitle, HeaderWash, PageHeader, Tabs } from '../components/dashboard/ui.jsx'
import { Button, EmptyState, ErrorState, SkeletonRows } from '../components/ui/index.js'
import { NOTIFICATION_TYPES, isToday, relativeTime } from '../features/account/adapters.js'
import { useNotificationActions, useNotificationFeed } from '../features/account/useAccountData.js'
import { NotificationCategoriesCard } from '../features/account/SettingsBlocks.jsx'

const VISUALS = {
  transaction: { icon: ArrowLeftRight, tint: 'bg-brand-100 text-brand-600', pill: 'bg-brand-100 text-brand-700' },
  security: { icon: ShieldCheck, tint: 'bg-violet-100 text-violet-600', pill: 'bg-blue-100 text-royal' },
  promotion: { icon: Gift, tint: 'bg-brand-100 text-brand-600', pill: 'bg-violet-100 text-violet-600' },
  system: { icon: Info, tint: 'bg-amber-100 text-amber-500', pill: 'bg-slate-100 text-ink-700' },
}
const TAB_ICONS = { transaction: ArrowLeftRight, security: ShieldCheck, promotion: Gift, system: Settings }

const ROW = 'group relative flex w-full items-center gap-4 rounded-3xl bg-white p-4 text-left shadow-soft ring-1 ring-slate-100/70 sm:p-5'

function NotificationRow({ n, onRead }) {
  const v = VISUALS[n.type] || VISUALS.system
  const Icon = v.icon
  const body = (
    <>
      {!n.read && <span aria-hidden="true" className="absolute left-2 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-blue-600 sm:left-2.5" />}
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full sm:h-14 sm:w-14 ${v.tint}`}><Icon className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className={`break-words text-base text-royal-900 sm:text-lg ${n.read ? 'font-bold opacity-90' : 'font-extrabold'}`}>
            {!n.read && <span className="sr-only">Unread: </span>}{n.title}
          </span>
          <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${v.pill}`}>{NOTIFICATION_TYPES[n.type]?.pill}</span>
        </span>
        {n.body && <span className="mt-0.5 block break-words text-sm text-ink-700">{n.body}</span>}
        <span className="mt-1 block text-xs text-ink-500">{relativeTime(n.createdAt)}</span>
      </span>
    </>
  )
  const hover = 'transition hover:-translate-y-0.5 hover:shadow-card'
  if (n.link) {
    return (
      <Link to={n.link} onClick={() => !n.read && onRead(n.id)} className={`${ROW} ${hover}`}>
        {body}
        <ChevronRight className="h-5 w-5 shrink-0 text-royal transition group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    )
  }
  if (!n.read) {
    return <button type="button" onClick={() => onRead(n.id)} className={`${ROW} ${hover}`} aria-label={`Mark as read: ${n.title}`}>{body}</button>
  }
  return <div className={ROW}>{body}</div>
}

export default function Notifications() {
  const [tab, setTab] = useState('all')
  const feed = useNotificationFeed(tab)
  const { markOne, markAll, markingAll } = useNotificationActions()
  const { items } = feed
  const unread = useMemo(() => items.filter((n) => !n.read).length, [items])

  const tabs = [{ id: 'all', label: 'All', icon: Bell }, ...Object.entries(NOTIFICATION_TYPES).map(([id, { label }]) => ({ id, label, icon: TAB_ICONS[id] }))]
  const todayCount = useMemo(() => items.filter((n) => isToday(n.createdAt)).length, [items])
  const summary = [
    { icon: Mail, value: `${items.length}${feed.hasNextPage ? '+' : ''}`, label: 'Shown', cls: 'bg-blue-50 text-royal' },
    { icon: Circle, value: unread, label: 'Unread', cls: 'bg-blue-50 text-blue-600 [&_svg]:fill-blue-600' },
    { icon: CalendarDays, value: todayCount, label: 'Today', cls: 'bg-violet-50 text-violet-600' },
  ]

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-[1280px] space-y-6">
        <HeaderWash />
        <PageHeader icon={BellRing} title="Notifications" subtitle="Stay updated with your account activities and latest offers.">
          <div className="flex items-center gap-4 rounded-3xl bg-brand-100/80 px-5 py-4 ring-1 ring-brand-100 lg:min-w-[26rem]" aria-live="polite">
            <ShieldCheck className="h-12 w-12 shrink-0 fill-brand-500 text-white" aria-hidden="true" />
            <div className="flex-1 leading-tight">
              <p className="text-lg font-extrabold text-royal-900">{unread ? `${unread} new notification${unread > 1 ? 's' : ''}` : 'All caught up!'}</p>
              <p className="mt-1 text-sm text-ink-500">{unread ? 'Open a notification to mark it as read.' : 'You have no new notifications'}</p>
            </div>
            {unread > 0 ? (
              <Button variant="ghost" className="!rounded-full !bg-white !px-4 !py-2 shadow-soft hover:!bg-brand-50" loading={markingAll} loadingText="Marking…" onClick={() => markAll()}>Mark all read</Button>
            ) : (
              <Smile className="hidden h-14 w-14 shrink-0 fill-brand-500 text-white sm:block" aria-hidden="true" />
            )}
          </div>
        </PageHeader>

        <Tabs tabs={tabs} value={tab} onChange={setTab} ariaLabel="Notification categories" />

        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
          <div>
            {feed.isLoading ? (
              <div className="rounded-3xl bg-white p-6 shadow-soft"><SkeletonRows rows={4} /></div>
            ) : feed.isError && items.length === 0 ? (
              <div className="rounded-3xl bg-white shadow-soft"><ErrorState error={feed.error} title="Couldn't load notifications" onRetry={feed.refetch} retrying={feed.isFetching} /></div>
            ) : items.length === 0 ? (
              <div className="rounded-3xl bg-white shadow-soft">
                <EmptyState icon={Bell} title={tab === 'all' ? 'No notifications yet' : `No ${NOTIFICATION_TYPES[tab]?.label.toLowerCase()} notifications`} description="When something happens on your account, it will show up here." />
              </div>
            ) : (
              <>
                <ul className="space-y-3" aria-label="Notifications">
                  {items.map((n) => <li key={n.id}><NotificationRow n={n} onRead={markOne} /></li>)}
                </ul>
                {feed.isError && (
                  <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">
                    We couldn't refresh your notifications. <button type="button" className="underline" onClick={() => (feed.hasNextPage ? feed.fetchNextPage() : feed.refetch())}>Try again</button>
                  </p>
                )}
                {feed.hasNextPage && (
                  <div className="mt-5 flex justify-center">
                    <Button variant="outline" loading={feed.isFetchingNextPage} loadingText="Loading…" onClick={() => feed.fetchNextPage()}>Load more</Button>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="space-y-6">
            <Card>
              <CardTitle icon={BarChart3}>Notification Summary</CardTitle>
              <ul className="mt-4 grid grid-cols-3 gap-3">
                {summary.map(({ icon: Icon, value, label, cls }) => (
                  <li key={label} className={`rounded-2xl p-3 text-center ${cls}`}>
                    <Icon className="mx-auto h-6 w-6" aria-hidden="true" />
                    <p className="mt-1 text-xl font-extrabold leading-none text-royal-900">{value}</p>
                    <p className="mt-1 text-xs text-ink-500">{label}</p>
                  </li>
                ))}
              </ul>
            </Card>
            <NotificationCategoriesCard />
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}
