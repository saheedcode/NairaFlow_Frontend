import { Link } from 'react-router-dom'
import { Home } from 'lucide-react'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { prefetchPath } from '../routes/lazyPages.js'
import { navSectionsForRole } from '../routes/nav.js'

/** Admin landing: one card per admin screen, straight from the admin nav. Screens still being built are shown disabled. */
export default function AdminHome() {
  const sections = navSectionsForRole('admin').map((s) => ({ ...s, items: s.items.filter((i) => i.to !== '/admin') })).filter((s) => s.items.length)
  return (
    <div className="relative mx-auto max-w-[1280px] space-y-8">
      <HeaderWash />
      <PageHeader icon={Home} title="Admin" subtitle="Platform earnings, settings and operations" />
      {sections.map((s) => (
        <section key={s.title} aria-labelledby={`admin-${s.title}`}>
          <h2 id={`admin-${s.title}`} className="mb-3 text-sm font-bold uppercase tracking-wide text-ink-500">{s.title}</h2>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {s.items.map((i) => (
              <li key={i.key}>
                {i.soon ? (
                  <Card className="h-full !p-5 opacity-70" data-testid={`admin-card-${i.key}`}>
                    <p className="font-extrabold">{i.label} <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink-500">Soon</span></p>
                    {i.desc && <p className="mt-1 text-sm text-ink-500">{i.desc}</p>}
                  </Card>
                ) : (
                  <Link to={i.to} onMouseEnter={() => prefetchPath(i.to)} className="block h-full rounded-3xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-royal">
                    <Card className="h-full !p-5 transition hover:shadow-card" data-testid={`admin-card-${i.key}`}>
                      <p className="font-extrabold text-royal-900">{i.label}</p>
                      {i.desc && <p className="mt-1 text-sm text-ink-500">{i.desc}</p>}
                    </Card>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
