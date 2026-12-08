import { useMemo, useRef, useState } from 'react'
import { REGION_INFO } from '../engine/science'
import type { Region } from '../engine/types'
import './charts.css'

// ------------------------------------------------------------------ benchmark bars
interface BenchRow { id: string; name: string; family: string; score: number; ofBest: number; hitBest: number; ms: number; evals: number; proven?: number }

export function BenchChart({ rows }: { rows: BenchRow[] }) {
  const sorted = [...rows].sort((a, b) => (a.id === 'v1' ? 1 : b.id === 'v1' ? -1 : b.ofBest - a.ofBest))
  const [open, setOpen] = useState(false)
  return (
    <figure className="chart bench">
      <figcaption className="chart-title">Share of the best session found, per algorithm</figcaption>
      <ul className="bench-rows">
        <li className="bench-head small" aria-hidden><span>Algorithm</span><span>Share of best</span><span>Found best</span><span>Time</span></li>
        {sorted.map((r) => (
          <li key={r.id} className={r.id === 'v1' ? 'is-v1' : ''} title={`${r.name}: ${r.ofBest}% of best, found the best ${r.hitBest}% of the time, ${r.ms} ms, ${r.evals.toLocaleString('en')} evaluations`}>
            <span className="bench-name">{r.name}<span className="small muted">{r.family}</span></span>
            <span className="bench-track">
              <span className="bench-bar" style={{ width: `calc((100% - 3.2rem) * ${Math.max(0.5, r.ofBest) / 100})` }} />
              <span className="bench-val num">{r.ofBest}%</span>
            </span>
            <span className="bench-hit num">{r.hitBest}%</span>
            <span className="bench-ms num">{r.ms < 1 ? '<1' : Math.round(r.ms)} ms</span>
          </li>
        ))}
      </ul>
      <button className="linkish small" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? 'Hide' : 'Show'} the numbers as a table</button>
      {open && (
        <table className="data-table small">
          <thead><tr><th>Algorithm</th><th>Mean score</th><th>% of best</th><th>Found best</th><th>Mean time</th><th>Evaluations</th></tr></thead>
          <tbody>{sorted.map((r) => <tr key={r.id}><td>{r.name}</td><td>{r.score}</td><td>{r.ofBest}%</td><td>{r.hitBest}%</td><td>{r.ms} ms</td><td>{r.evals.toLocaleString('en')}</td></tr>)}</tbody>
        </table>
      )}
    </figure>
  )
}

// ------------------------------------------------------------------ weekly volume
interface VolRow { region: Region; achieved: number; target: number; low: number; high: number }

export function VolumeChart({ rows }: { rows: VolRow[] }) {
  const major = rows.filter((r) => r.high > 0)
  const max = Math.max(...major.map((r) => Math.max(r.high, r.achieved))) * 1.08
  const pct = (x: number) => `${(x / max) * 100}%`
  return (
    <figure className="chart volume">
      <figcaption className="chart-title">Weekly sets per muscle <span className="muted">against the recommended range</span></figcaption>
      <ul className="vol-rows">
        {major.map((r) => {
          const g = REGION_INFO[r.region].group
          const status = r.achieved < r.low ? 'below range' : r.achieved > r.high ? 'above range' : 'in range'
          return (
            <li key={r.region} title={`${REGION_INFO[r.region].label}: ${r.achieved} sets a week, recommended ${r.low}–${r.high} (${status})`}>
              <span className="vol-name">{REGION_INFO[r.region].label}</span>
              <span className="vol-track">
                <span className="vol-band" style={{ left: pct(r.low), width: pct(r.high - r.low) }} />
                <span className={`vol-bar ${g}`} style={{ width: pct(r.achieved) }} />
              </span>
              <span className="vol-val"><span className="num">{r.achieved}</span>{status !== 'in range' && <span className="small muted"> {status}</span>}</span>
            </li>
          )
        })}
      </ul>
      <p className="small muted vol-key"><span className="vol-key-band" /> Recommended weekly range for your goal and level. Secondary muscles count as half a set.</p>
    </figure>
  )
}

// ------------------------------------------------------------------ convergence lines
export interface Series { id: string; name: string; points: [number, number][] }

export function ConvergenceChart({ series, active, onActive }: { series: Series[]; active: string; onActive: (id: string) => void }) {
  const W = 720, H = 300, L = 44, R = 16, T = 14, B = 34
  const ref = useRef<SVGSVGElement>(null)
  const [hoverX, setHoverX] = useState<number | null>(null)
  const { xMax, yMin, yMax } = useMemo(() => {
    const xs = series.flatMap((s) => s.points.map((p) => p[0]))
    const ys = series.flatMap((s) => s.points.map((p) => p[1]).filter((y) => y > 0))
    return { xMax: Math.max(10, ...xs), yMin: Math.max(0, Math.floor((Math.min(...ys, 100) - 5) / 10) * 10), yMax: 100 }
  }, [series])
  const x = (v: number) => L + (Math.log10(Math.max(1, v)) / Math.log10(xMax)) * (W - L - R)
  const y = (v: number) => T + (1 - (Math.max(yMin, v) - yMin) / (yMax - yMin)) * (H - T - B)
  const invX = (px: number) => Math.pow(10, ((px - L) / (W - L - R)) * Math.log10(xMax))
  const valueAt = (s: Series, ev: number) => {
    let v = s.points[0]?.[1] ?? 0
    for (const [e, sc] of s.points) { if (e <= ev) v = sc; else break }
    return v
  }
  const path = (s: Series) => {
    let d = ''
    let prevY: number | null = null
    for (const [e, sc] of s.points) {
      const px = x(e), py = y(sc)
      d += prevY === null ? `M${px},${py}` : `H${px}V${py}`
      prevY = py
    }
    return d + `H${x(xMax)}`
  }
  const ticks = [1, 10, 100, 1000, 10000, 100000].filter((t) => t <= xMax * 1.01)
  const yTicks = Array.from({ length: Math.floor((yMax - yMin) / 10) + 1 }, (_, i) => yMin + i * 10)
  const ordered = [...series.filter((s) => s.id !== active), ...series.filter((s) => s.id === active)]
  const evAt = hoverX === null ? null : invX(hoverX)
  return (
    <figure className="chart conv">
      <figcaption className="chart-title">Best session score so far, by number of sessions evaluated <span className="muted">(log scale)</span></figcaption>
      <div className="conv-wrap">
        <svg
          ref={ref} viewBox={`0 0 ${W} ${H}`} className="conv-svg" role="img"
          aria-label="Convergence of each algorithm"
          onPointerMove={(e) => {
            const rect = ref.current!.getBoundingClientRect()
            const px = ((e.clientX - rect.left) / rect.width) * W
            setHoverX(px >= L && px <= W - R ? px : null)
          }}
          onPointerLeave={() => setHoverX(null)}
        >
          {yTicks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 8} y={y(t) + 4} textAnchor="end" className="tick">{t}</text></g>)}
          {ticks.map((t) => <text key={t} x={x(t)} y={H - 12} textAnchor="middle" className="tick">{t >= 1000 ? `${t / 1000}k` : t}</text>)}
          {ordered.map((s) => (
            <path key={s.id} d={path(s)} className={s.id === active ? 'line active' : 'line'} onClick={() => onActive(s.id)} />
          ))}
          {hoverX !== null && <line x1={hoverX} x2={hoverX} y1={T} y2={H - B} className="crosshair" />}
          {hoverX !== null && evAt !== null && series.filter((s) => s.id === active).map((s) => (
            <circle key={s.id} cx={hoverX} cy={y(valueAt(s, evAt))} r={5} className="dot" />
          ))}
        </svg>
        {hoverX !== null && evAt !== null && (
          <div className="conv-tip small" style={{ left: `${(hoverX / W) * 100}%` }}>
            <b>{Math.round(evAt).toLocaleString('en')} evaluations</b>
            {series.map((s) => (
              <span key={s.id} className={s.id === active ? 'on' : ''}>{s.name} <span className="num">{valueAt(s, evAt).toFixed(1)}</span></span>
            ))}
          </div>
        )}
      </div>
    </figure>
  )
}
