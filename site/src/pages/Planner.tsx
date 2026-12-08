import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { alternatives, DEFAULT_PROFILE, listJoin, swapExercise } from '../engine/program'
import { ALGORITHMS, type AlgorithmId } from '../engine/search'
import { GOAL_INFO, MAJOR, REGION_INFO, cooldownSeconds, warmupSeconds } from '../engine/science'
import type { Emphasis, Exercise, Goal, Joint, Level, PlannedExercise, Profile, Program, Region, Session } from '../engine/types'
import { Flipbook } from '../components/Flipbook'
import { VolumeChart } from '../components/Charts'
import { DAYS_LONG, DAYS_SHORT, Legend, WeekBars, type Plate } from '../components/WeekBars'
import { encodeProfile, href, requestPlan, setProfile, useExercises, useProfile } from '../lib/client'
import './planner.css'

export const GEAR: { id: string; label: string }[] = [
  { id: 'barbell', label: 'Barbell and rack' }, { id: 'dumbbells', label: 'Dumbbells' }, { id: 'bench', label: 'Bench' },
  { id: 'pullupbar', label: 'Pull-up bar' }, { id: 'dipbars', label: 'Dip bars' }, { id: 'kettlebells', label: 'Kettlebells' },
  { id: 'cable', label: 'Cable station' }, { id: 'machines', label: 'Machines' }, { id: 'ezbar', label: 'EZ bar' },
  { id: 'bands', label: 'Resistance bands' }, { id: 'abwheel', label: 'Ab wheel' }, { id: 'box', label: 'Plyo box' },
  { id: 'medball', label: 'Medicine ball' }, { id: 'swissball', label: 'Exercise ball' }, { id: 'foamroller', label: 'Foam roller' },
  { id: 'jumprope', label: 'Jump rope' }, { id: 'specialty', label: 'Sleds, chains, rings' },
]
const PRESETS: { id: string; label: string; gear: string[] }[] = [
  { id: 'gym', label: 'Full gym', gear: DEFAULT_PROFILE.gear },
  { id: 'home', label: 'Home, dumbbells', gear: ['dumbbells', 'bench', 'pullupbar', 'bands'] },
  { id: 'bar', label: 'Bodyweight + bar', gear: ['pullupbar', 'dipbars'] },
  { id: 'none', label: 'No equipment', gear: [] },
]
const LEVELS: { id: Level; label: string }[] = [{ id: 'beginner', label: 'Beginner' }, { id: 'intermediate', label: 'Intermediate' }, { id: 'expert', label: 'Advanced' }]
const GOALS: Goal[] = ['hypertrophy', 'strength', 'endurance']
const GOAL_SHORT: Record<Goal, string> = { hypertrophy: 'Muscle', strength: 'Strength', endurance: 'Fitness' }
const JOINTS: { id: Joint; label: string }[] = [{ id: 'knees', label: 'Knees' }, { id: 'lowerback', label: 'Lower back' }, { id: 'shoulders', label: 'Shoulders' }, { id: 'wrists', label: 'Wrists' }]
const FOCUS: { v: Emphasis; label: string }[] = [{ v: 0, label: 'Skip' }, { v: 0.5, label: 'Less' }, { v: 1, label: 'Normal' }, { v: 1.4, label: 'More' }]

export function Planner() {
  const profile = useProfile()
  const all = useExercises()
  const [program, setProgram] = useState<Program | null>(null)
  const [solving, setSolving] = useState(true)
  const [ms, setMs] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(0)

  useEffect(() => {
    const ticket = ++latest.current
    setSolving(true)
    const t = setTimeout(() => {
      requestPlan(profile)
        .then((r) => { if (ticket === latest.current) { setProgram(r.program); setMs(r.ms); setError(null) } })
        .catch((e) => { if (ticket === latest.current) setError(String(e.message ?? e)) })
        .finally(() => { if (ticket === latest.current) setSolving(false) })
    }, program ? 220 : 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile])

  return (
    <div className="wrap planner">
      <header className="page-head planner-head">
        <h1>Build your program</h1>
        <p>Change anything on the left and the program re-solves in your browser.</p>
        <a className="btn small jump" href="#program" onClick={(e) => { e.preventDefault(); document.getElementById('program')?.scrollIntoView({ behavior: 'smooth' }) }}>Jump to your program</a>
      </header>
      <div className="planner-grid">
        <ProfileForm profile={profile} />
        <section className="results" id="program" aria-busy={solving} aria-live="polite">
          {error && <p className="error">The planner stopped with an error: {error}. Try a different setup or reload the page.</p>}
          {!program && !error && <p className="muted">Solving your week…</p>}
          {program && all && <ProgramView program={program} all={all} solving={solving} ms={ms} onChange={setProgram} />}
        </section>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ form
function ProfileForm({ profile: p }: { profile: Profile }) {
  const set = (patch: Partial<Profile>) => setProfile({ ...p, ...patch })
  const toggleDay = (d: number) => {
    const has = p.days.includes(d)
    if (has && p.days.length <= 2) return
    if (!has && p.days.length >= 6) return
    set({ days: has ? p.days.filter((x) => x !== d) : [...p.days, d].sort() })
  }
  const toggleGear = (g: string) => set({ gear: p.gear.includes(g) ? p.gear.filter((x) => x !== g) : [...p.gear, g] })
  const preset = PRESETS.find((x) => x.gear.length === p.gear.length && x.gear.every((g) => p.gear.includes(g)))?.id
  const focused = MAJOR.filter((r) => (p.emphasis[r] ?? 1) !== 1)

  return (
    <form className="pform no-print" onSubmit={(e) => e.preventDefault()} aria-label="Your training profile">
      <fieldset>
        <legend className="label">Goal</legend>
        <div className="seg seg-full">
          {GOALS.map((g) => <button key={g} type="button" aria-pressed={p.goal === g} aria-label={GOAL_INFO[g].label} onClick={() => set({ goal: g })}>{GOAL_SHORT[g]}</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend className="label">Experience</legend>
        <div className="seg seg-full">
          {LEVELS.map((l) => <button key={l.id} type="button" aria-pressed={p.level === l.id} onClick={() => set({ level: l.id })}>{l.label}</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend className="label">Training days <span className="muted">({p.days.length} a week, 2 to 6)</span></legend>
        <div className="days">
          {DAYS_SHORT.map((d, i) => (
            <button key={d} type="button" aria-pressed={p.days.includes(i)} aria-label={DAYS_LONG[i]} onClick={() => toggleDay(i)}>{d.slice(0, 2)}</button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="label">Session length</legend>
        <div className="minutes">
          <span className="num">{p.minutes}</span><span className="muted">min</span>
          <input type="range" min={30} max={120} step={5} value={p.minutes} aria-label="Minutes per session" onChange={(e) => set({ minutes: Number(e.target.value) })} />
        </div>
      </fieldset>
      <fieldset>
        <legend className="label">Equipment</legend>
        <div className="seg seg-full seg-wrap">
          {PRESETS.map((x) => <button key={x.id} type="button" aria-pressed={preset === x.id} onClick={() => set({ gear: x.gear })}>{x.label}</button>)}
        </div>
        <div className="chips gear-chips">
          {GEAR.map((g) => <button key={g.id} type="button" className="chip" aria-pressed={p.gear.includes(g.id)} onClick={() => toggleGear(g.id)}>{g.label}</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend className="label">Go easy on</legend>
        <div className="chips">
          {JOINTS.map((j) => (
            <button key={j.id} type="button" className="chip" aria-pressed={p.avoid.includes(j.id)}
              onClick={() => set({ avoid: p.avoid.includes(j.id) ? p.avoid.filter((x) => x !== j.id) : [...p.avoid, j.id] })}>{j.label}</button>
          ))}
        </div>
      </fieldset>
      <details className="focus" open={focused.length > 0}>
        <summary className="label">Muscle focus {focused.length > 0 && <span className="muted">({focused.length} changed)</span>}</summary>
        <div className="focus-rows">
          {MAJOR.map((r) => (
            <div key={r} className="focus-row">
              <span><span className={`sw ${REGION_INFO[r].group}`} />{REGION_INFO[r].label}</span>
              <div className="seg seg-mini" role="group" aria-label={`${REGION_INFO[r].label} focus`}>
                {FOCUS.map((f) => (
                  <button key={f.label} type="button" aria-pressed={(p.emphasis[r] ?? 1) === f.v}
                    onClick={() => set({ emphasis: { ...p.emphasis, [r]: f.v } })}>{f.label}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </details>
      <fieldset className="weight">
        <label className="label" htmlFor="kg">Body weight, for calorie estimates</label>
        <div className="kg"><input id="kg" type="number" min={35} max={200} value={p.bodyweightKg} onChange={(e) => set({ bodyweightKg: Math.max(35, Math.min(200, Number(e.target.value) || 70)) })} /><span className="muted">kg</span></div>
      </fieldset>
      <button type="button" className="linkish small" onClick={() => setProfile(DEFAULT_PROFILE)}>Reset to defaults</button>
    </form>
  )
}

// ------------------------------------------------------------------ program
function ProgramView({ program, all, solving, ms, onChange }: { program: Program; all: Exercise[]; solving: boolean; ms: number; onChange: (p: Program) => void }) {
  const p = program.profile
  const plates = useMemo(() => {
    const out: Record<number, Plate[]> = {}
    for (const s of program.sessions) {
      const per = new Map<Region, number>()
      for (const m of s.main) for (const r of m.exercise.regions) if (MAJOR.includes(r)) per.set(r, (per.get(r) ?? 0) + m.sets / m.exercise.regions.length)
      out[s.day] = [...per].map(([region, sets]) => ({ region, sets }))
    }
    return out
  }, [program])
  const weeklySets = program.sessions.reduce((a, s) => a + s.main.reduce((b, m) => b + m.sets, 0), 0)
  const avgMin = Math.round(program.sessions.reduce((a, s) => a + s.minutes, 0) / Math.max(1, program.sessions.length))
  const kcal = program.sessions.reduce((a, s) => a + s.kcal, 0)
  const [copied, setCopied] = useState(false)
  const share = () => {
    const url = `${location.origin}${location.pathname}#/plan?p=${encodeProfile(p)}`
    navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800) })
  }
  const splitName = p.days.length <= 3 ? 'Full body' : p.days.length === 4 ? 'Upper / lower' : 'Push / pull / legs'

  return (
    <div className={`program ${solving ? 'is-solving' : ''}`}>
      <div className="program-top">
        <div>
          <h2 className="program-title">{splitName}, {p.days.length} days</h2>
          <p className="program-sub muted">
            {GOAL_INFO[p.goal].label}. {weeklySets} working sets a week, about {avgMin} minutes a session, roughly {kcal.toLocaleString('en')} kcal a week.
          </p>
        </div>
        <div className="program-actions no-print">
          <button className="btn ghost small" onClick={() => setProfile({ ...p, seed: p.seed + 1 })}>Shuffle exercises</button>
          <button className="btn ghost small" onClick={share}>{copied ? 'Link copied' : 'Copy link'}</button>
          <button className="btn small" onClick={() => window.print()}>Print</button>
        </div>
      </div>
      <p className="solve-status small muted no-print">
        {solving ? 'Re-solving…' : `Solved in ${ms} ms: ${program.split.nodes.toLocaleString('en')} split nodes, ${program.sessions.length} sessions searched.`}
      </p>

      <div className="program-week">
        <WeekBars days={plates} trainingDays={p.days} onDayClick={(d) => document.getElementById(`day-${d}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
        <Legend />
      </div>

      {program.notes.length > 0 && (
        <ul className="notes">{program.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      )}

      <div className="sessions">
        {program.sessions.map((s, i) => (
          <SessionSheet key={s.day} s={s} idx={i} p={p} all={all} program={program} onChange={onChange} />
        ))}
      </div>

      <div className="program-bottom">
        <VolumeChart rows={program.weekly} />
        <BlockTable program={program} />
      </div>
      <p className="small muted fineprint">
        Times include warm-up, rest and setup. Calories use MET values from the Compendium of Physical Activities and are
        rough estimates. Start every new exercise light and stop if anything hurts.
      </p>
    </div>
  )
}

function SessionSheet({ s, idx, p, all, program, onChange }: { s: Session; idx: number; p: Profile; all: Exercise[]; program: Program; onChange: (p: Program) => void }) {
  const [open, setOpen] = useState<number | null>(null)
  const groups = [...new Set(s.regions.map((r) => REGION_INFO[r].group))]
  const finishesEarly = s.minutes < p.minutes - 9
  const alg = ALGORITHMS[s.solvedBy as AlgorithmId]?.name ?? s.solvedBy
  const used = new Set(program.sessions.flatMap((x) => x.main.map((m) => m.exercise.id)))
  return (
    <article className="sheet" id={`day-${s.day}`}>
      <header className="sheet-head">
        <div>
          <h3>{DAYS_LONG[s.day]}</h3>
          <p className="sheet-regions">{groups.map((g) => <span key={g} className={`sw ${g}`} />)}{listJoin(s.regions.map((r) => REGION_INFO[r].label))}</p>
        </div>
        <dl className="sheet-meta">
          <div><dt>Time</dt><dd className="num">{s.minutes}<small> min</small></dd></div>
          <div><dt>Energy</dt><dd className="num">{s.kcal}<small> kcal</small></dd></div>
          <div><dt>Score</dt><dd className="num">{Math.round(s.score)}<small>/100</small></dd></div>
        </dl>
      </header>
      <p className="sheet-line small"><b>Warm-up, {Math.round(warmupSeconds(p.minutes) / 60)} min:</b> {s.warmup.map((e) => e.name).join(', ')}, then ramp-up sets for the first lift.</p>
      <ol className="lifts">
        {s.main.map((m, k) => (
          <Lift key={m.exercise.id} m={m} n={k + 1} open={open === k} onToggle={() => setOpen(open === k ? null : k)}
            alts={open === k ? alternatives(all, p, m.exercise, used) : []}
            onSwap={(next) => { onChange(swapExercise(program, idx, k, next)); setOpen(null) }} />
        ))}
        {s.finisher && (
          <li className="lift finisher">
            <div className="lift-row">
              <span className="lift-n num">+</span>
              <Flipbook ex={s.finisher.exercise} size="sm" />
              <span className="lift-name"><b>{s.finisher.exercise.name}</b><span className="small muted">Conditioning finisher</span></span>
              <span className="lift-dose"><span className="num">{s.finisher.sets}</span> rounds<span className="small muted">{s.finisher.reps}</span></span>
            </div>
          </li>
        )}
      </ol>
      <p className="sheet-line small"><b>Cool-down, {Math.round(cooldownSeconds(p.minutes) / 60)} min:</b> {s.cooldown.map((e) => e.name).join(', ') || 'easy walking and breathing'}.</p>
      <p className="sheet-foot small muted">
        Built by {alg}{s.stats.bound !== undefined && s.stats.bound - s.score < 0.05 ? ', proven optimal' : ''}.
        {finishesEarly && ` Finishes early: today's targets are met in ${s.minutes} minutes, so extra sets would only add fatigue.`}
      </p>
    </article>
  )
}

function Lift({ m, n, open, onToggle, alts, onSwap }: { m: PlannedExercise; n: number; open: boolean; onToggle: () => void; alts: Exercise[]; onSwap: (e: Exercise) => void }) {
  const [hover, setHover] = useState(false)
  const e = m.exercise
  return (
    <li className={`lift ${open ? 'open' : ''}`}>
      <button className="lift-row" onClick={onToggle} aria-expanded={open} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
        <span className="lift-n num">{n}</span>
        <Flipbook ex={e} size="sm" play={hover || open} />
        <span className="lift-name">
          <b>{e.name}</b>
          <span className="small muted">{[...e.primary, ...e.secondary.slice(0, 2)].join(', ')}</span>
        </span>
        <span className="lift-dose">
          <span><span className="num">{m.sets}</span> × {m.reps}</span>
          <span className="small muted">rest {m.restSec >= 120 ? `${m.restSec / 60} min` : `${m.restSec} s`}</span>
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="lift-more" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }}>
            <div className="lift-more-in">
              <Flipbook ex={e} size="md" play />
              <div>
                {m.note && <p className="lift-note">{m.note}</p>}
                <ol className="steps small">{e.steps.map((st, i) => <li key={i}>{st}</li>)}</ol>
                <p className="small muted"><a href={href(`/exercises?id=${encodeURIComponent(e.id)}`)}>Full details</a></p>
              </div>
              {alts.length > 0 && (
                <div className="swap no-print">
                  <p className="label">Swap for a similar exercise</p>
                  <div className="chips">
                    {alts.map((a) => <button key={a.id} className="chip" onClick={() => onSwap(a)}>{a.name}</button>)}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  )
}

function BlockTable({ program }: { program: Program }) {
  const first = program.sessions[0]?.main[0]
  return (
    <div className="block-table">
      <p className="chart-title">Four-week block</p>
      <table className="data-table">
        <thead><tr><th>Week</th><th>Effort</th><th>Sets</th></tr></thead>
        <tbody>
          {program.weeks.map((w) => (
            <tr key={w.week}>
              <td><b>{w.week}. {w.label}</b></td>
              <td>{w.rir}</td>
              <td>{w.setFactor < 1 ? 'About 60% of the sets' : w.extraSetOnFirst ? `As planned, plus one set on the first lift${first ? ` (${first.exercise.name})` : ''}` : 'As planned'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">"Reps in reserve" means stopping each set with that many reps left. When you hit the top of a rep range at the planned effort, add weight next time.</p>
    </div>
  )
}
