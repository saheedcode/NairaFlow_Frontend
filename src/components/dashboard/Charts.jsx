import { useId, useState } from 'react'
import { formatCompact, formatNaira } from '../../lib/money.js'

/** Smooth path through points using Catmull-Rom -> cubic Bezier. */
export function smoothPath(pts, t = 0.18) {
  if (pts.length < 2) return ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] || p2
    const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t]
    const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t]
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`
  }
  return d
}

export function Sparkline({ data, color = '#10b981', className = 'h-10 w-24' }) {
  const id = useId()
  const w = 100
  const h = 40
  const min = Math.min(...data)
  const max = Math.max(...data)
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 4 - ((v - min) / (max - min || 1)) * (h - 10)])
  const line = smoothPath(pts)
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Smallest "nice" number (1, 2, 2.5, 5 x 10^n) that is >= x. Chart geometry only: never used for money amounts. */
function niceCeil(x) {
  if (!(x > 0)) return 1
  const mag = 10 ** Math.floor(Math.log10(x))
  const f = x / mag
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag
}

/**
 * Income vs spent line chart. `data` = [{ label, tick, income, spent }] with INTEGER KOBO values (needs 2+ points).
 * The y-axis scales to the data; labels and the tooltip are formatted from kobo. A visually hidden table carries the
 * same numbers for screen readers (the SVG itself is decorative).
 */
export function OverviewChart({ data, initial, caption = 'Income and spending over the last 30 days' }) {
  const id = useId()
  const [active, setActive] = useState(initial ?? data.length - 1)
  const W = 640
  const H = 260
  const pad = { l: 56, r: 16, t: 16, b: 30 }
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const peakKobo = data.reduce((m, d) => Math.max(m, d.income, d.spent), 0)
  const step = niceCeil(peakKobo / 100 / 3) // naira per gridline, 3 intervals
  const max = step * 3 * 100 // kobo at the top gridline
  const x = (i) => pad.l + (i / (data.length - 1)) * iw
  const y = (v) => pad.t + ih - (v / max) * ih
  const inc = data.map((d, i) => [x(i), y(d.income)])
  const spt = data.map((d, i) => [x(i), y(d.spent)])
  const ticks = [0, 1, 2, 3].map((n) => Math.round(step * n * 100))
  const a = data[Math.min(active, data.length - 1)]
  const idx = data.indexOf(a)
  const tipLeft = Math.min(Math.max((x(idx) / W) * 100, 16), 78)

  function onMove(e) {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    const i = Math.round(((px - pad.l) / iw) * (data.length - 1))
    setActive(Math.min(data.length - 1, Math.max(0, i)))
  }

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full touch-none" onMouseMove={onMove} onTouchMove={(e) => onMove(e.touches[0])} aria-hidden="true">
        <defs>
          <linearGradient id={id + 'a'} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#10b981" stopOpacity=".22" />
            <stop offset="1" stopColor="#10b981" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id + 'b'} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2563eb" stopOpacity=".18" />
            <stop offset="1" stopColor="#2563eb" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeDasharray="3 5" />
            <text x={pad.l - 10} y={y(t) + 4} textAnchor="end" className="fill-ink-500 text-[11px]">
              {t === 0 ? '0' : formatCompact(t)}
            </text>
          </g>
        ))}
        <path d={`${smoothPath(spt)} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${id}b)`} />
        <path d={`${smoothPath(inc)} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${id}a)`} />
        <path d={smoothPath(spt)} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" />
        <path d={smoothPath(inc)} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" />
        {data.map((d, i) =>
          d.tick ? (
            <text key={d.label + i} x={x(i)} y={H - 8} textAnchor={i === data.length - 1 ? 'end' : 'middle'} className="fill-ink-500 text-[11px]">
              {d.label}
            </text>
          ) : null
        )}
        <line x1={x(idx)} x2={x(idx)} y1={pad.t} y2={y(0)} stroke="#10b981" strokeDasharray="3 4" opacity=".6" />
        <circle cx={x(idx)} cy={y(a.income)} r="5" fill="#fff" stroke="#10b981" strokeWidth="3" />
        <circle cx={x(idx)} cy={y(a.spent)} r="5" fill="#fff" stroke="#2563eb" strokeWidth="3" />
      </svg>
      <div
        className="pointer-events-none absolute top-1 -translate-x-1/2 rounded-xl bg-white px-3 py-2 text-xs shadow-card ring-1 ring-slate-100"
        style={{ left: `${tipLeft}%` }}
        aria-hidden="true"
      >
        <p className="font-semibold text-ink-700">{a.label}</p>
        <p className="flex items-center gap-1.5 font-extrabold text-ink"><i className="h-2 w-2 rounded-full bg-brand-500" />{formatNaira(a.income)}</p>
        <p className="flex items-center gap-1.5 font-semibold text-ink-500"><i className="h-2 w-2 rounded-full bg-blue-600" />{formatNaira(a.spent)}</p>
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr><th scope="col">Day</th><th scope="col">Income</th><th scope="col">Spent</th></tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key || d.label}><th scope="row">{d.label}</th><td>{formatNaira(d.income)}</td><td>{formatNaira(d.spent)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
