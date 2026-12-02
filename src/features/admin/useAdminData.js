import { useMemo } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext.jsx'
import { keys } from '../../lib/queryKeys.js'
import { shouldRetry } from '../../lib/queryClient.js'
import { earningsDashboard, earningsSeries, listAuditLogs, listCommissions, listRules, updateRule } from '../../lib/api/admin.js'
import {
  ADMIN_PAGE_SIZE, COMMISSION_RULE_KEY, commissionApiParams, isMissingEndpoint, nextCursorOf, normalizeCommissions, normalizeRateHistory,
  normalizeRateRule, normalizeSeries, normalizeSummary, seriesParams, totalCountOf,
} from './adapters.js'

/** Admin queries only run for a signed-in admin. The backend still enforces it (a 403 is shown as "not authorised"). */
function useAdminEnabled() {
  const { role, status } = useAuth()
  return status === 'authenticated' && role === 'admin'
}

/** 4xx (a 403, a missing optional endpoint) will not change on retry; anything else retries like the rest of the app. */
const retryAdmin = shouldRetry

/** Admin earnings dashboard. Refreshes on focus; `refresh` is the manual button. */
export function useEarningsSummary() {
  const enabled = useAdminEnabled()
  const q = useQuery({
    queryKey: keys.adminEarnings(),
    queryFn: ({ signal }) => earningsDashboard({ signal }),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    retry: retryAdmin,
  })
  const summary = useMemo(() => normalizeSummary(q.data), [q.data])
  return { ...q, summary }
}

/** Daily/monthly chart points. A server without the endpoint (404/501) yields `unavailable`, and the chart just hides. */
export function useEarningsSeries(granularity) {
  const enabled = useAdminEnabled()
  const params = useMemo(() => seriesParams(granularity), [granularity])
  const q = useQuery({
    queryKey: keys.adminSeries(params),
    queryFn: ({ signal }) => earningsSeries(params, { signal }),
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    retry: retryAdmin,
  })
  const points = useMemo(() => normalizeSeries(q.data, granularity), [q.data, granularity])
  return { ...q, points, unavailable: isMissingEndpoint(q.error) }
}

/** Commission history with server-side filters and cursor pagination. Each row appears once even if pages overlap. */
export function useCommissionList(filters) {
  const enabled = useAdminEnabled()
  const params = commissionApiParams(filters)
  const q = useInfiniteQuery({
    queryKey: keys.adminCommissions(params),
    queryFn: ({ signal, pageParam }) => listCommissions({ ...params, limit: ADMIN_PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) }, { signal }),
    initialPageParam: '',
    getNextPageParam: (last) => nextCursorOf(last),
    enabled,
    staleTime: 20_000,
    refetchOnWindowFocus: true,
    retry: retryAdmin,
  })
  const rows = useMemo(() => {
    const seen = new Set()
    return (q.data?.pages || []).flatMap(normalizeCommissions).filter((r) => (seen.has(r.key) ? false : seen.add(r.key)))
  }, [q.data])
  return { ...q, rows, total: totalCountOf(q.data?.pages?.[0]) }
}

/** The commission-rate rule from admin/rules/. `rule` is null when the backend has no such rule. */
export function useCommissionRule() {
  const enabled = useAdminEnabled()
  const q = useQuery({ queryKey: keys.adminRules(), queryFn: ({ signal }) => listRules({ signal }), enabled, staleTime: 15_000, refetchOnWindowFocus: true, retry: retryAdmin })
  const rule = useMemo(() => normalizeRateRule(q.data), [q.data])
  return { ...q, rule }
}

/** Previous rate changes (audit log filtered to this rule). Read-only. */
export function useCommissionHistory(ruleKey = COMMISSION_RULE_KEY) {
  const enabled = useAdminEnabled()
  const params = { object: ruleKey, limit: 20 }
  const q = useQuery({
    queryKey: keys.adminAudit(params),
    queryFn: ({ signal }) => listAuditLogs(params, { signal }),
    enabled,
    staleTime: 15_000,
    retry: retryAdmin,
  })
  const changes = useMemo(() => normalizeRateHistory(q.data), [q.data])
  return { ...q, changes, unavailable: isMissingEndpoint(q.error) }
}

/**
 * PATCH admin/rules/<key>/ { value: <bps integer>, reason }. The rate is an integer number of basis points. Saving the
 * same value twice is harmless, so a plain mutation is enough here (no money moves). On success the rule list and the
 * change history are refetched so the screen shows what the backend actually stored.
 */
export function useUpdateCommissionRate(ruleKey = COMMISSION_RULE_KEY) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ bps, reason }) => updateRule(ruleKey, { value: bps, reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.adminRules() })
      qc.invalidateQueries({ queryKey: ['nf', 'admin', 'audit'] })
    },
  })
}
