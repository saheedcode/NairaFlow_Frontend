import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import FeatureGate from './components/FeatureGate.jsx'
import { ConfigGate } from './components/shell/ConfigBanner.jsx'
import RouteEffects from './components/shell/RouteEffects.jsx'
import SkipLink from './components/shell/SkipLink.jsx'
import { AdminRoute, ComplianceRoute, GuestRoute, MerchantRoute, ProtectedRoute, RoleRoute } from './routes/guards.jsx'
import { pages } from './routes/lazyPages.js'
import { STAFF_ROLES } from './routes/roles.js'
import PublicLayout from './routes/PublicLayout.jsx'
import ShellLayout from './routes/ShellLayout.jsx'

function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1))
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' })
        return
      }
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

// Every page is lazy (see routes/lazyPages.js). Two layout routes decide the chrome:
//   PublicLayout: landing, auth, staff/compliance notices, 404  -> connectivity banners + full-page fallback
//   ShellLayout:  signed-in dashboard + admin  -> sidebar/header/banners stay mounted between pages
export default function App() {
  return (
    <>
      <SkipLink />
      <ScrollManager />
      <RouteEffects />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<pages.Home />} />

          {/* API-dependent routes sit behind ConfigGate: a production build with a bad VITE_API_URL shows a banner here. */}
          <Route element={<ConfigGate />}>
            {/* Signed-out only: signed-in users are sent to ?next= or their role home */}
            <Route element={<GuestRoute />}>
              <Route path="/login" element={<pages.Login />} />
              <Route path="/signup" element={<pages.Signup />} />
            </Route>
            <Route path="/forgot-password" element={<pages.ForgotPassword />} />

            {/* Token links work whether or not the user is signed in */}
            <Route path="/reset-password" element={<pages.ResetPassword />} />
          </Route>

          {/* Staff-only roles have no customer wallet. Their tools are not built yet, so each lands on a calm notice. */}
          <Route element={<ConfigGate />}>
            <Route element={<RoleRoute roles={STAFF_ROLES} />}>
              <Route path="/staff" element={<pages.Staff />} />
            </Route>
            <Route element={<ComplianceRoute />}>
              <Route path="/compliance" element={<pages.Staff area="compliance" />} />
              <Route path="/compliance/beneficiaries" element={<pages.ComplianceBeneficiaries />} />
            </Route>
          </Route>
          <Route path="/cashier" element={<Navigate to="/staff" replace />} />

          <Route path="*" element={<pages.NotFound />} />
        </Route>

        <Route element={<ConfigGate />}>
          {/* Signed-in users (staff-only roles are sent to their own home) */}
          <Route element={<ProtectedRoute />}>
            <Route element={<ShellLayout />}>
              <Route path="/dashboard" element={<pages.Dashboard />} />
              <Route path="/dashboard/transactions" element={<pages.Transactions />} />
              <Route path="/dashboard/send" element={<pages.Withdrawals />} />
              <Route path="/dashboard/statement" element={<pages.Statement />} />
              <Route path="/dashboard/withdrawals" element={<pages.Withdrawals />} />
              <Route path="/dashboard/withdrawals/:id" element={<pages.Withdrawals />} />
              <Route path="/dashboard/bills" element={<FeatureGate feature="bills"><pages.PayBills /></FeatureGate>} />
              <Route path="/dashboard/airtime" element={<FeatureGate feature="airtime"><pages.BuyAirtime /></FeatureGate>} />
              <Route path="/dashboard/virtual" element={<FeatureGate feature="funding"><pages.VirtualAccounts /></FeatureGate>} />
              {/* Merchant-only (backend enforces too) */}
              <Route element={<MerchantRoute />}>
                <Route path="/dashboard/stores" element={<FeatureGate feature="merchant"><pages.Stores /></FeatureGate>} />
              </Route>
              <Route path="/dashboard/kyc" element={<pages.Kyc />} />
              <Route path="/dashboard/kyc/:step" element={<pages.Kyc />} />
              <Route path="/dashboard/profile" element={<pages.Profile />} />
              <Route path="/dashboard/notifications" element={<FeatureGate feature="notifications"><pages.Notifications /></FeatureGate>} />
              <Route path="/dashboard/settings" element={<pages.Settings />} />
              <Route path="/dashboard/disputes" element={<FeatureGate feature="disputes"><pages.Disputes /></FeatureGate>} />
              <Route path="/dashboard/disputes/new" element={<FeatureGate feature="disputes"><pages.ReportProblem /></FeatureGate>} />
              <Route path="/dashboard/disputes/:reference" element={<FeatureGate feature="disputes"><pages.DisputeDetail /></FeatureGate>} />
              <Route path="/dashboard/help" element={<pages.Help />} />
              {/* No backend yet: clearly disabled Coming-soon screens, never fake data */}
              <Route path="/dashboard/cards" element={<pages.ComingSoon feature="cards" />} />
              <Route path="/dashboard/loans" element={<pages.ComingSoon feature="loans" />} />
              <Route path="/dashboard/business" element={<pages.ComingSoon feature="business" />} />
            </Route>
          </Route>

          <Route element={<AdminRoute />}>
            <Route element={<ShellLayout />}>
              <Route path="/admin" element={<pages.AdminHome />} />
              <Route path="/admin/earnings" element={<pages.AdminEarnings />} />
              <Route path="/admin/earnings/withdrawals" element={<pages.AdminWithdrawals />} />
              <Route path="/admin/earnings/withdrawals/:id" element={<pages.AdminWithdrawals />} />
              <Route path="/admin/commissions" element={<FeatureGate feature="adminCommissions"><pages.AdminCommissions /></FeatureGate>} />
              <Route path="/admin/commission-settings" element={<FeatureGate feature="adminCommissions"><pages.AdminCommissionSettings /></FeatureGate>} />
              {/* Withdrawals, audit logs (Part 18) and rules/KYC/disputes/routes (Part 19) are not built yet */}
              <Route path="/admin/*" element={<pages.RolePlaceholder title="Admin" part="18 or 19" embedded />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </>
  )
}
