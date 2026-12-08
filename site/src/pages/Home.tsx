import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useInView, useReducedMotion } from 'motion/react'
import bench from '../data/bench.json'
import { DEFAULT_PROFILE, WEEKS } from '../engine/program'
import { sessionPool } from '../engine/pool'
import { rng } from '../engine/rng'
import { REGION_INFO, sessionBudget } from '../engine/science'
import { greedy, simulatedAnnealing } from '../engine/search'
import { SessionProblem } from '../engine/session'
import { planSplit } from '../engine/split'
import type { Exercise, Profile, Region, SplitEvent } from '../engine/types'
import { v1Plan } from '../engine/v1'
import { Flipbook } from '../components/Flipbook'
import { Legend, WeekBars, DAYS_LONG, type Plate } from '../components/WeekBars'
import { href, useExercises } from '../lib/client'
import { BenchChart } from '../components/Charts'
import './home.css'

const MADLIB_PROFILE: Profile = { ...DEFAULT_PROFILE, days: [0, 2, 4], minutes: 60, avoid: ['knees'] }
const HERO_PROFILE: Profile = { ...DEFAULT_PROFILE, days: [0, 1, 3, 4], minutes: 70, goal: 'hypertrophy' }

export function Home() {
  const exercises = useExercises()
  return (
    <>
      <Hero />
      <Steps />
      <Algorithms />
      {exercises && <ThenAndNow all={exercises} />}
      {exercises && <Dataset all={exercises} />}
    </>
  )
}

// ------------------------------------------------------------------ hero
function Hero() {
  const reduce = useReducedMotion()
  const split = useMemo(() => planSplit(HERO_PROFILE), [])
  const final = useMemo(() => toPlates(split.assignment, split.perSession), [split])
  const heroMax = useMemo(() => Math.max(...Object.values(final).map((ps) => ps.reduce((a, p) => a + p.sets, 0))), [final])
  const lastSolution = useMemo(() => split.trace.map((e) => e.t).lastIndexOf('solution'), [split])
  const steps = Math.min(split.trace.length, Math.max(lastSolution + 1, 140))
  const [i, setI] = useState(reduce ? steps : 0)
  const [run, setRun] = useState(0)

  useEffect(() => {
    if (reduce) { setI(steps); return }
    setI(0)
    let k = 0
    const t = setInterval(() => {
      k++
      setI(k)
      if (k >= steps) clearInterval(t)
    }, 52)
    return () => clearInterval(t)
  }, [run, reduce, steps])

  const playing = i < steps
  const { plates, assigned, backtracks, solutions, last } = useMemo(() => replay(split.trace.slice(0, i), split.perSession), [i, split])
  const shown = playing ? plates : final

  return (
    <section className="hero wrap">
      <div className="hero-copy">
        <h1>Your training week, solved.</h1>
        <p className="hero-sub">
          Tell Setlist which days you can train, for how long, with what equipment. A constraint solver lays out
          your week so every muscle gets two sessions and 48 hours of rest. Then a search algorithm picks each
          exercise, set and rest period.
        </p>
        <div className="hero-cta">
          <a className="btn" href={href('/plan')}>Build my program</a>
          <a className="btn ghost" href="#how">See how it works</a>
        </div>
        <p className="small muted hero-foot">
          Free, runs entirely in your browser, no account. 880 exercises, each with start and end photos.
        </p>
      </div>
      <div className="hero-solver" aria-live="off">
        <div className="solver-head">
          <span className="solver-title">{playing ? 'Solving a 4-day week' : 'Solved: upper / lower, 4 days'}</span>
          {!playing && !reduce && (
            <button className="btn ghost small" onClick={() => setRun((r) => r + 1)}>Replay</button>
          )}
        </div>
        <WeekBars days={shown} trainingDays={HERO_PROFILE.days} size="hero" scaleMax={heroMax} perPlate={3.5} caption="Each bar is a training day. Plate width shows how many sets that muscle gets." />
        <div className="solver-readout">
          <div><span className="num">{playing ? assigned : split.nodes.toLocaleString('en')}</span><span>{playing ? 'assignments' : 'nodes searched'}</span></div>
          <div><span className="num">{playing ? backtracks : split.backtracks.toLocaleString('en')}</span><span>backtracks</span></div>
          <div><span className="num">{playing ? solutions : `${split.ms}`}</span><span>{playing ? 'solutions' : 'ms'}</span></div>
          <p className="solver-line small">
            {playing
              ? last ?? 'Starting with the most constrained muscle'
              : 'Branch and bound kept searching after the first valid week and kept the most balanced one.'}
          </p>
        </div>
        <Legend />
      </div>
    </section>
  )
}

function replay(events: SplitEvent[], per: Partial<Record<Region, number>>) {
  const days: Record<number, Plate[]> = {}
  let assigned = 0, backtracks = 0, solutions = 0
  let last: string | undefined
  for (const e of events) {
    if (e.t === 'assign' && e.region !== undefined && e.day !== undefined) {
      days[e.day] = [...(days[e.day] ?? []).filter((p) => p.region !== e.region), { region: e.region, sets: per[e.region] ?? 3 }]
      assigned++
      last = `Placing ${REGION_INFO[e.region].label.toLowerCase()} on ${DAYS_LONG[e.day]}`
    } else if (e.t === 'unassign' && e.region !== undefined && e.day !== undefined) {
      days[e.day] = (days[e.day] ?? []).filter((p) => p.region !== e.region)
      backtracks++
      last = `Backtracking: ${REGION_INFO[e.region].label.toLowerCase()} comes off ${DAYS_LONG[e.day]}`
    } else if (e.t === 'solution') {
      solutions++
      last = `Valid week found, soft cost ${e.cost}`
    }
  }
  return { plates: days, assigned, backtracks, solutions, last }
}

function toPlates(assignment: Record<number, Region[]>, per: Partial<Record<Region, number>>) {
  const days: Record<number, Plate[]> = {}
  for (const [d, regs] of Object.entries(assignment)) days[Number(d)] = regs.map((r) => ({ region: r, sets: per[r] ?? 3 }))
  return days
}

// ------------------------------------------------------------------ steps
function Steps() {
  const ref = useRef<HTMLDivElement>(null)
  const near = useInView(ref, { once: true, margin: '300px 0px' })
  const compact = useMemo(() => {
    if (!near) return {}
    const s = planSplit(MADLIB_PROFILE)
    return toPlates(s.assignment, s.perSession)
  }, [near])
  const weights = [
    { label: 'Volume target met', w: 66, cls: 'legs' },
    { label: 'Exercise quality', w: 15, cls: 'pull' },
    { label: 'Compound lifts', w: 13, cls: 'push' },
    { label: 'Time used', w: 6, cls: 'core' },
  ]
  return (
    <section id="how" className="how wrap">
      <h2>How a program gets built</h2>
      <ol className="step-list">
        <li className="step">
          <span className="step-n num">1</span>
          <div className="step-text">
            <h3>You describe your week</h3>
            <p>Which days, how many minutes, what equipment you have, what you are training for, and any joints to go easy on. Nothing else.</p>
          </div>
          <p className="madlib">
            I train <b>Mon, Wed and Fri</b> for <b>60 minutes</b>, mostly to <b>build muscle</b>, in <b>a full gym</b>, and my <b>knees</b> need a break.
          </p>
        </li>
        <li className="step">
          <span className="step-n num">2</span>
          <div className="step-text">
            <h3>The week is a constraint problem</h3>
            <p>
              Each muscle needs a number of sessions. Each session is a variable whose domain is your training days. The
              solver must keep 48 hours between sessions of the same muscle and fit the work into your session length.
              It also prefers balanced days and, from four days up, coherent splits like upper / lower or push / pull / legs.
            </p>
            <p className="small muted">Backtracking with minimum-remaining-values, forward checking and least-constraining-value ordering, then branch and bound on the soft costs.</p>
          </div>
          <div className="step-vis" ref={ref}><WeekBars days={compact} trainingDays={MADLIB_PROFILE.days} size="compact" /></div>
        </li>
        <li className="step">
          <span className="step-n num">3</span>
          <div className="step-text">
            <h3>Every session is a search problem</h3>
            <p>
              For each day, the planner chooses exercises and set counts from the exercises your equipment allows. A
              session scores highest when it hits each muscle's set target, uses well-known lifts, starts with compound
              movements and fits your time. Two exercises of the same movement pattern for the same muscle cost points.
            </p>
          </div>
          <div className="step-vis">
            <div className="weights" role="img" aria-label="Objective weights: volume 66%, quality 15%, compound lifts 13%, time used 6%">
              {weights.map((x) => <span key={x.label} className={`plate-seg ${x.cls}`} style={{ flexGrow: x.w }} />)}
            </div>
            <ul className="weights-key small">
              {weights.map((x) => <li key={x.label}><span className={`sw ${x.cls}`} />{x.label} <span className="num">{x.w}%</span></li>)}
            </ul>
          </div>
        </li>
        <li className="step">
          <span className="step-n num">4</span>
          <div className="step-text">
            <h3>Four weeks, then repeat</h3>
            <p>The week repeats for a four-week block. Effort goes up each week, then a lighter week lets you recover before the next block.</p>
          </div>
          <div className="step-vis block">
            {WEEKS.map((w) => (
              <div key={w.week} className="block-col">
                <span className="block-bar" style={{ height: `${(w.setFactor + (w.extraSetOnFirst ? 0.12 : 0)) * (w.week === 4 ? 60 : 52 + w.week * 8)}px` }} />
                <span className="block-label">Week {w.week}</span>
                <span className="small muted">{w.label}</span>
              </div>
            ))}
          </div>
        </li>
      </ol>
    </section>
  )
}

// ------------------------------------------------------------------ algorithms
function Algorithms() {
  const s = bench.summary
  const hill = s.find((x) => x.id === 'hill')!
  const astar = s.find((x) => x.id === 'astar')!
  const dfs = s.find((x) => x.id === 'dfs')!
  const greedyRow = s.find((x) => x.id === 'greedy')!
  return (
    <section className="algos wrap">
      <div className="algos-copy">
        <h2>Seven searchers, one problem</h2>
        <p>
          The same {bench.instances} session problems, drawn from random people and weeks, went to every algorithm. Bars
          show how close each one got to the best session any of them found.
        </p>
        <ul className="findings">
          <li><b>Hill climbing with restarts</b> found the best session {hill.hitBest}% of the time, in about {Math.round(hill.ms)} ms.</li>
          <li><b>A*</b> is the only one that can prove a session is optimal. Within its budget it did so for {astar.proven}% of problems.</li>
          <li><b>Greedy</b> is fifty times faster than anything else and lands at {greedyRow.ofBest}%, which makes it a good starting point for A*.</li>
          <li><b>Depth-first search</b> wanders: {dfs.evals.toLocaleString('en')} evaluations to reach {dfs.ofBest}%.</li>
        </ul>
        <a className="btn ghost" href={href('/lab')}>Race them yourself</a>
      </div>
      <BenchChart rows={s} />
    </section>
  )
}

// ------------------------------------------------------------------ v1 vs v2
function ThenAndNow({ all }: { all: Exercise[] }) {
  const ref = useRef<HTMLElement>(null)
  const near = useInView(ref, { once: true, margin: '400px 0px' })
  const { v1, v2 } = useMemo(() => {
    if (!near) return { v1: [] as Exercise[], v2: [] as { e: Exercise; sets: number }[] }
    const regions: Region[] = ['chest', 'shoulders', 'triceps']
    const p: Profile = { ...DEFAULT_PROFILE, minutes: 60 }
    const v1 = v1Plan(all, p.gear, p.level, regions, 60 * 60)
    const targets = { chest: 6, shoulders: 5, triceps: 4.5 }
    const r = rng(4)
    const pool = sessionPool(all, p, regions, r.next)
    const P = new SessionProblem({ pool, targets, budgetSec: sessionBudget(p.goal, 60), goal: p.goal, level: p.level })
    const a = greedy(P, { rng: r }), b = simulatedAnnealing(P, { rng: r, budget: 15000 })
    const best = b.ev.score > a.ev.score ? b : a
    return { v1, v2: best.items.map((it) => ({ e: pool[it.ex], sets: it.sets })) }
  }, [all, near])
  const v1Row = bench.summary.find((x) => x.id === 'v1')!
  const bestRow = [...bench.summary].filter((x) => x.id !== 'v1').sort((a, b) => b.ofBest - a.ofBest)[0]
  return (
    <section className="then wrap" ref={ref}>
      <h2>Same request, two planners</h2>
      <p className="then-lede">
        Asked for a 60-minute chest, shoulders and triceps session in a full gym, the 2024 class version and the current
        planner give very different answers.
      </p>
      <div className="then-grid">
        <div className="then-col old">
          <h3>2024 class version</h3>
          <p className="small muted">Sorted by difficulty, then by a made-up "cost". Stops when duration and cost both land near a target ratio.</p>
          <ol className="ex-list">
            {v1.map((e) => (
              <li key={e.id}><Flipbook ex={e} size="sm" /><span><b>{e.name}</b><span className="small muted">3 × 12, every exercise</span></span></li>
            ))}
          </ol>
          {v1.length > 0 && <p className="verdict">{v1Verdict(v1)}</p>}
        </div>
        <div className="then-col new">
          <h3>Setlist today</h3>
          <p className="small muted">Optimises set targets per muscle, movement variety and exercise quality, inside a realistic time budget.</p>
          <ol className="ex-list">
            {v2.map(({ e, sets }) => (
              <li key={e.id}><Flipbook ex={e} size="sm" /><span><b>{e.name}</b><span className="small muted">{sets} sets, {e.mechanic === 'compound' ? 'compound' : 'isolation'}</span></span></li>
            ))}
          </ol>
          <p className="verdict">Chest, shoulders and triceps each get direct work, compounds first, no duplicated patterns.</p>
        </div>
      </div>
      <div className="then-stats">
        <div><span className="num">{v1Row.ofBest}%</span><span>how close v1 sessions came to the best session found, on average</span></div>
        <div><span className="num">{bestRow.ofBest}%</span><span>the same figure for {bestRow.name.toLowerCase()}, the best current algorithm</span></div>
        <div><span className="num">{bench.v1Timing.overBudget}%</span><span>of v1 sessions overran the time they were given</span></div>
      </div>
      <details className="changes">
        <summary>Everything that changed since the class project</summary>
        <ul>
          <li><b>Data.</b> 880 exercises instead of 873, 77 missing equipment values and 91 missing mechanics filled in, labelling errors fixed. Every exercise now has a movement pattern, the specific gear it needs (pull-up bar, bench, dip bars instead of "other"), a staple score, the joints it loads and a MET value.</li>
          <li><b>Model.</b> The old "cost" number and the fixed 7–9 minute duration per exercise are gone. Time now comes from reps, tempo, rest and setup for the goal you pick. Quality is measured as weekly sets per muscle against evidence-based targets.</li>
          <li><b>Week planning.</b> The old schedule paired muscle groups with a fixed rule. The week is now a real CSP with recovery and capacity constraints, solved with MRV, forward checking and branch and bound.</li>
          <li><b>Search.</b> DFS, DLS, A*, hill climbing and a CSP planner were kept and rebuilt on the new objective. Greedy, simulated annealing and a genetic algorithm were added. A* now uses a proven admissible bound and is tested against brute force.</li>
          <li><b>Product.</b> A Streamlit demo and a static mock-up became a working site with a real planner, a lab and an exercise library, all running in the browser.</li>
        </ul>
      </details>
    </section>
  )
}

function v1Verdict(v1: Exercise[]): string {
  const parts: string[] = []
  const missing = (['chest', 'shoulders', 'triceps'] as Region[]).filter((r) => !v1.some((e) => e.regions.includes(r)))
  if (missing.length) parts.push(`No ${missing.map((m) => REGION_INFO[m].label.toLowerCase()).join(' or ')} exercise at all.`)
  const counts = new Map<string, number>()
  for (const e of v1) counts.set(e.pattern, (counts.get(e.pattern) ?? 0) + 1)
  const [pat, n] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? ['', 0]
  const names: Record<string, string> = { vpush: 'overhead presses', hpush: 'bench presses', delt: 'raises', triceps: 'triceps extensions', curl: 'curls' }
  if (n >= 3) parts.push(`${n} ${names[pat] ?? 'exercises of the same movement'} in one session.`)
  const off = v1.filter((e) => !e.regions.some((r) => ['chest', 'shoulders', 'triceps'].includes(r)))
  if (off.length) parts.push(`${off.map((e) => e.name).join(', ')} trains something else entirely.`)
  return parts.join(' ') || 'Works, but every exercise gets the same 3 × 12 regardless of what it is.'
}

// ------------------------------------------------------------------ dataset
function Dataset({ all }: { all: Exercise[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { margin: '-15% 0px' })
  const seen = useInView(ref, { once: true, margin: '200px 0px' })
  const picks = useMemo(() => {
    const ids = ['Barbell_Squat', 'Pullups', 'Barbell_Deadlift', 'Dumbbell_Bench_Press', 'Goblet_Squat', 'Face_Pull', 'Barbell_Hip_Thrust', 'Hammer_Curls', 'Seated_Cable_Rows', 'Dips_-_Triceps_Version', 'Standing_Military_Press', 'Hanging_Leg_Raise']
    return ids.map((id) => all.find((e) => e.id === id)).filter(Boolean) as Exercise[]
  }, [all])
  const gearKinds = new Set(all.flatMap((e) => e.gear.flatMap((g) => g.split('|')))).size
  const patterns = new Set(all.map((e) => e.pattern)).size
  const staples = all.filter((e) => e.staple >= 0.7).length
  return (
    <section className="dataset wrap">
      <div className="dataset-copy">
        <h2>880 exercises, re-annotated for planning</h2>
        <p>
          The open free-exercise-db describes what each exercise is. A planner also has to know how it is used, so every
          record was enriched with explicit, reviewable rules.
        </p>
        <dl className="facts">
          <div><dt className="num">{patterns}</dt><dd>movement patterns, so a session never stacks three bench-press variants</dd></div>
          <div><dt className="num">{gearKinds}</dt><dd>kinds of gear, so "a pull-up bar and dumbbells" is a real setup</dd></div>
          <div><dt className="num">{staples}</dt><dd>staple lifts marked by hand, so plans favour exercises coaches actually programme</dd></div>
          <div><dt className="num">4</dt><dd>joint-stress flags for people who need to go easy on knees, lower back, shoulders or wrists</dd></div>
        </dl>
        <a className="btn ghost" href={href('/exercises')}>Browse the exercises</a>
      </div>
      <div className="flipwall" ref={ref}>
        {picks.map((e, k) => (
          <motion.a
            key={e.id}
            href={href(`/exercises?id=${encodeURIComponent(e.id)}`)}
            className="flipwall-item"
            initial={{ opacity: 0 }}
            animate={seen ? { opacity: 1 } : {}}
            transition={{ delay: k * 0.04 }}
          >
            <Flipbook ex={e} play={inView} interval={600 + (k % 4) * 90} />
            <span className="small">{e.name}</span>
          </motion.a>
        ))}
      </div>
    </section>
  )
}
