import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { MAJOR, REGION_INFO } from '../engine/science'
import type { Exercise, Region } from '../engine/types'
import { Flipbook } from '../components/Flipbook'
import { href, useExercises, useRoute } from '../lib/client'
import { GEAR } from './Planner'
import './library.css'

const PATTERN_LABEL: Record<string, string> = {
  squat: 'Squat / lunge', hinge: 'Hinge / bridge', hpush: 'Horizontal push', vpush: 'Overhead push', hpull: 'Row',
  vpull: 'Vertical pull', chestiso: 'Chest fly', delt: 'Shoulder raise', curl: 'Curl', triceps: 'Triceps extension',
  kneeflex: 'Leg curl', kneeext: 'Leg extension', calf: 'Calf raise', hipab: 'Hip ab/adduction', shrug: 'Shrug',
  grip: 'Grip / forearm', neck: 'Neck', flexion: 'Core flexion', antiext: 'Core anti-extension', rotation: 'Core rotation',
  carry: 'Carry / sled', power: 'Olympic / power', jump: 'Jump', throw: 'Throw', cardio: 'Cardio', mobility: 'Mobility drill',
  stretch: 'Static stretch', smr: 'Foam rolling',
}
const LEVEL_LABEL: Record<string, string> = { beginner: 'Beginner', intermediate: 'Intermediate', expert: 'Advanced' }
const PAGE = 48

export function Library() {
  const all = useExercises()
  const { query } = useRoute()
  const openId = query.get('id')
  const [q, setQ] = useState('')
  const [region, setRegion] = useState<Region | null>(null)
  const [kind, setKind] = useState<'all' | 'strength' | 'other'>('all')
  const [bodyweight, setBodyweight] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const [hover, setHover] = useState<string | null>(null)

  const list = useMemo(() => {
    if (!all) return []
    const needle = q.trim().toLowerCase()
    return all
      .filter((e) => !needle || e.name.toLowerCase().includes(needle) || e.primary.some((m) => m.includes(needle)))
      .filter((e) => !region || e.regions.includes(region))
      .filter((e) => kind === 'all' || (kind === 'strength' ? ['main', 'accessory', 'power'].includes(e.role) : !['main', 'accessory', 'power'].includes(e.role)))
      .filter((e) => !bodyweight || e.gear.length === 0)
      .sort((a, b) => (needle ? 0 : b.staple - a.staple) || a.name.localeCompare(b.name))
  }, [all, q, region, kind, bodyweight])
  useEffect(() => setLimit(PAGE), [q, region, kind, bodyweight])

  const selected = all?.find((e) => e.id === openId) ?? null
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && openId) location.hash = '/exercises' }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openId])

  return (
    <div className="wrap library">
      <header className="page-head">
        <h1>Exercises</h1>
        <p>All 880 exercises the planner chooses from, most standard first. Hover a card to see the movement.</p>
      </header>
      <div className="lib-filters">
        <input type="search" placeholder="Search by name or muscle" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search exercises" />
        <div className="chips" role="group" aria-label="Muscle">
          <button className="chip" aria-pressed={region === null} onClick={() => setRegion(null)}>All muscles</button>
          {MAJOR.map((r) => (
            <button key={r} className="chip" aria-pressed={region === r} onClick={() => setRegion(region === r ? null : r)}>
              <span className={`sw ${REGION_INFO[r].group}`} />{REGION_INFO[r].label}
            </button>
          ))}
        </div>
        <div className="lib-row2">
          <div className="seg">
            <button aria-pressed={kind === 'all'} onClick={() => setKind('all')}>Everything</button>
            <button aria-pressed={kind === 'strength'} onClick={() => setKind('strength')}>Strength and power</button>
            <button aria-pressed={kind === 'other'} onClick={() => setKind('other')}>Cardio and mobility</button>
          </div>
          <button className="chip" aria-pressed={bodyweight} onClick={() => setBodyweight(!bodyweight)}>No equipment needed</button>
          <span className="small muted">{list.length} exercises</span>
        </div>
      </div>

      {!all && <p className="muted">Loading exercises…</p>}
      {all && list.length === 0 && <p className="muted">No exercise matches. Try a shorter search or clear a filter.</p>}
      <ul className="lib-grid">
        {list.slice(0, limit).map((e) => (
          <li key={e.id}>
            <a href={href(`/exercises?id=${encodeURIComponent(e.id)}`)} className="lib-card" onPointerEnter={() => setHover(e.id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(e.id)} onBlur={() => setHover(null)}>
              <Flipbook ex={e} play={hover === e.id} />
              <span className="lib-name">{e.name}</span>
              <span className="small muted">{PATTERN_LABEL[e.pattern]}, {LEVEL_LABEL[e.level].toLowerCase()}</span>
            </a>
          </li>
        ))}
      </ul>
      {list.length > limit && (
        <div className="lib-more"><button className="btn ghost" onClick={() => setLimit(limit + PAGE * 2)}>Show {Math.min(PAGE * 2, list.length - limit)} more</button></div>
      )}

      <AnimatePresence>
        {selected && <Detail key={selected.id} e={selected} />}
      </AnimatePresence>
    </div>
  )
}

function Detail({ e }: { e: Exercise }) {
  const gear = e.gear.length ? e.gear.map((g) => g.split('|').map((x) => GEAR.find((y) => y.id === x)?.label ?? x).join(' or ')).join(', ') : 'None, bodyweight'
  return (
    <>
      <motion.a className="scrim" href={href('/exercises')} aria-label="Close" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.aside
        className="detail" role="dialog" aria-modal="true" aria-label={e.name}
        initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 40 }}
      >
        <a className="detail-close btn ghost small" href={href('/exercises')}>Close</a>
        <h2>{e.name}</h2>
        <Flipbook ex={e} size="lg" play />
        <dl className="detail-facts">
          <div><dt>Primary</dt><dd>{e.primary.join(', ')}</dd></div>
          {e.secondary.length > 0 && <div><dt>Secondary</dt><dd>{e.secondary.join(', ')}</dd></div>}
          <div><dt>Pattern</dt><dd>{PATTERN_LABEL[e.pattern]}</dd></div>
          <div><dt>Gear</dt><dd>{gear}</dd></div>
          <div><dt>Level</dt><dd>{LEVEL_LABEL[e.level]}</dd></div>
          <div><dt>Staple score</dt><dd>{e.staple.toFixed(2)} <span className="muted small">(1 = a lift every coach programmes)</span></dd></div>
          <div><dt>Loads</dt><dd>{e.joints.length ? e.joints.map((j) => ({ lowerback: 'lower back' } as Record<string, string>)[j] ?? j).join(', ') : 'No flagged joints'}</dd></div>
          <div><dt>Energy</dt><dd>{e.met} MET</dd></div>
        </dl>
        {e.steps.length > 0 && (
          <>
            <h3>How to do it</h3>
            <ol className="steps">{e.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </>
        )}
      </motion.aside>
    </>
  )
}
