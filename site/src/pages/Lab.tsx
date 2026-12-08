import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import bench from '../data/bench.json'
import type { LabRun } from '../engine/lab'
import { ALGORITHMS, type AlgorithmId } from '../engine/search'
import { GOAL_INFO, REGION_INFO } from '../engine/science'
import { planSplit } from '../engine/split'
import type { Region } from '../engine/types'
import { BenchChart, ConvergenceChart } from '../components/Charts'
import { Flipbook } from '../components/Flipbook'
import { DAYS_LONG } from '../components/WeekBars'
import { href, requestLab, useProfile } from '../lib/client'
import { listJoin } from '../engine/program'
import './lab.css'

const ORDER = Object.keys(ALGORITHMS) as AlgorithmId[]

export function Lab() {
  const profile = useProfile()
  const split = useMemo(() => planSplit(profile), [profile])
  const days = profile.days.filter((d) => split.assignment[d]?.length)
  const [day, setDay] = useState(days[0] ?? 0)
  const [runs, setRuns] = useState<LabRun[]>([])
  const [meta, setMeta] = useState<{ regions: Region[]; poolSize: number; budgetMin: number } | null>(null)
  const [running, setRunning] = useState(false)
  const [active, setActive] = useState<AlgorithmId>('astar')

  const ticket = useRef(0)
  const run = useCallback((d: number) => {
    const mine = ++ticket.current
    setRuns([]); setMeta(null); setRunning(true)
    requestLab(profile, d, (r) => { if (mine === ticket.current) setRuns((prev) => [...prev.filter((x) => x.id !== r.id), r]) })
      .then((m) => { if (mine === ticket.current) setMeta(m) })
      .finally(() => { if (mine === ticket.current) setRunning(false) })
  }, [profile])

  useEffect(() => {
    const d = days.includes(day) ? day : days[0]
    if (d !== undefined) { setDay(d); run(d) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile])

  const best = Math.max(0, ...runs.map((r) => r.stats.score))
  const activeRun = runs.find((r) => r.id === active)
  const series = runs.map((r) => ({ id: r.id, name: ALGORITHMS[r.id].name, points: r.stats.trace }))

  return (
    <div className="wrap lab">
      <header className="page-head">
        <h1>Algorithm lab</h1>
        <p>Seven search algorithms get the same session to build. Watch how quickly each one finds a good session and how close it gets to the best.</p>
      </header>

      <section className="lab-setup">
        <p>
          Using your planner setup: <b>{GOAL_INFO[profile.goal].label.toLowerCase()}</b>, {profile.level === 'expert' ? 'advanced' : profile.level},
          {' '}{profile.days.length} days of {profile.minutes} minutes. <a href={href('/plan')}>Change it in the planner</a>.
        </p>
        <div className="lab-days">
          <span className="label">Session to solve</span>
          <div className="seg">
            {days.map((d) => (
              <button key={d} aria-pressed={d === day} onClick={() => { setDay(d); run(d) }} disabled={running}>
                {DAYS_LONG[d]}
              </button>
            ))}
          </div>
        </div>
        {meta && (
          <p className="small muted">
            {listJoin(meta.regions.map((r) => REGION_INFO[r].label))}. {meta.poolSize} candidate exercises,
            {' '}{meta.budgetMin} minutes of lifting time. Every subset of candidates with 2 to 5 sets each is a possible session.
          </p>
        )}
      </section>

      <section className="lab-main">
        <div className="lab-table-wrap">
          <table className="lab-table">
            <thead>
              <tr><th>Algorithm</th><th>Score</th><th>Evaluations</th><th>Time</th></tr>
            </thead>
            <tbody>
              {ORDER.map((id) => {
                const r = runs.find((x) => x.id === id)
                const proven = r && id === 'astar' && r.stats.bound !== undefined && r.stats.bound - r.stats.score < 1e-6
                return (
                  <tr key={id} className={`${active === id ? 'active' : ''} ${r ? '' : 'pending'}`} onClick={() => setActive(id)}>
                    <td>
                      <button className="algo-name" onClick={() => setActive(id)} aria-pressed={active === id}>
                        <b>{ALGORITHMS[id].name}</b>
                        <span className="small muted">{ALGORITHMS[id].family}</span>
                      </button>
                    </td>
                    <td>
                      {r ? (
                        <span className="score">
                          <span className="num">{r.stats.score.toFixed(1)}</span>
                          {r.stats.score >= best - 0.05 && <span className="tag best">best</span>}
                          {proven && <span className="tag">proven optimal</span>}
                          {id === 'astar' && !proven && r.stats.bound !== undefined && <span className="small muted">bound {r.stats.bound.toFixed(1)}</span>}
                        </span>
                      ) : <span className="muted small">{running ? 'running…' : ''}</span>}
                    </td>
                    <td className="num-cell">{r ? r.evaluations.toLocaleString('en') : ''}</td>
                    <td className="num-cell">{r ? `${r.stats.ms < 1 ? '<1' : Math.round(r.stats.ms)} ms` : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="small muted">Click a row to highlight it in the chart and see the session it built.</p>
        </div>
        <div className="lab-chart">
          {series.length > 0 && <ConvergenceChart series={series} active={active} onActive={(id) => setActive(id as AlgorithmId)} />}
        </div>
      </section>

      {activeRun && (
        <section className="lab-result">
          <div>
            <h2>{ALGORITHMS[active].name}</h2>
            <p>{ALGORITHMS[active].blurb}</p>
            <p className="small muted">
              Score {activeRun.stats.score.toFixed(1)}, {Math.round(activeRun.coverage * 100)}% of the set targets met,
              {' '}{activeRun.minutes} minutes of lifting.
            </p>
          </div>
          <ol className="lab-session">
            {activeRun.exercises.map((e) => (
              <li key={e.id}><Flipbook ex={e} size="sm" /><span><b>{e.name}</b><span className="small muted">{e.sets} sets</span></span></li>
            ))}
            {activeRun.exercises.length === 0 && <li className="muted">No exercises fit.</li>}
          </ol>
        </section>
      )}

      <section className="lab-explain">
        <h2>What every algorithm is optimising</h2>
        <div className="explain-grid">
          <div>
            <p>
              A session is a set of exercises with a set count each. Its score out of 100 is a weighted sum of four things,
              minus penalties.
            </p>
            <ul className="formula">
              <li><b>66 ×</b> how much of each muscle's set target is met, weighted by target size. Secondary muscles count half; going far past a target loses points.</li>
              <li><b>15 ×</b> average "staple" score of the exercises, weighted by sets.</li>
              <li><b>13 ×</b> share of the big muscles that get a compound lift.</li>
              <li><b>6 ×</b> share of the available time used.</li>
              <li><b>−7</b> for every pair of exercises with the same movement pattern for the same muscle, plus small penalties for exercises above your level and for switching between too many stations.</li>
            </ul>
            <p className="small muted">Hard constraints: the session fits the time and holds at most eight exercises.</p>
          </div>
          <div>
            <h3>Why A* can prove optimality</h3>
            <p>
              A* builds sessions by adding exercises in a fixed order. For any partial session it computes an upper bound on
              the best score still reachable: the remaining time multiplied by the best score-per-second any remaining
              exercise could add, capped by what the unmet targets are worth. That bound never underestimates, so when the best
              open node's bound falls below the best session found, nothing left can beat it.
            </p>
            <p>
              The test suite checks this against brute force on small problems. In larger ones A* runs out of its node
              budget before closing the gap, which is why the planner runs it alongside greedy search, hill climbing and
              simulated annealing and keeps the best answer.
            </p>
          </div>
        </div>
      </section>

      <section className="lab-bench">
        <h2>Benchmark on {bench.instances} random problems</h2>
        <p>
          Random goals, levels, schedules, session lengths and equipment. The 2024 class version is included and scored with
          the same objective. It also assumed every exercise takes 7 to 9 minutes regardless of what it is, and {bench.v1Timing.overBudget}% of its sessions overran the time they were given.
        </p>
        <BenchChart rows={bench.summary} />
        <p className="small muted">Reproduce with <code>npm run bench</code> in the <code>site</code> folder. Generated {bench.generated}.</p>
      </section>
    </div>
  )
}
