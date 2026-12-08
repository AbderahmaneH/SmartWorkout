import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { REGION_INFO } from '../engine/science'
import type { Region } from '../engine/types'
import './WeekBars.css'

export const DAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const DAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export interface Plate { region: Region; sets: number }

interface Props {
  /** plates per weekday (0 = Monday); days missing from the map are rest days */
  days: Record<number, Plate[]>
  trainingDays?: number[]
  size?: 'hero' | 'normal' | 'compact'
  onDayClick?: (day: number) => void
  caption?: string
  /** fixed number of sets that fills the bar (keeps the scale stable while animating) */
  scaleMax?: number
  /** roughly how many sets one plate stands for */
  perPlate?: number
}

const ORDER: Record<string, number> = { legs: 0, push: 1, pull: 2, core: 3 }

export function WeekBars({ days, trainingDays, size = 'normal', onDayClick, caption, scaleMax, perPlate = 2 }: Props) {
  const reduce = useReducedMotion()
  // the busiest day fills most of the free width; every plate is scaled by the same factor
  const maxTotal = scaleMax ?? Math.max(1, ...Object.values(days).map((ps) => ps.reduce((a, p) => a + p.sets, 0)))
  return (
    <figure className={`week week-${size}`} aria-label={caption ?? 'Training week'}>
      {DAYS_SHORT.map((label, d) => {
        const plates = [...(days[d] ?? [])].sort(
          (a, b) => ORDER[REGION_INFO[a.region].group] - ORDER[REGION_INFO[b.region].group] || b.sets - a.sets,
        )
        const training = trainingDays ? trainingDays.includes(d) : plates.length > 0
        const total = plates.reduce((a, p) => a + p.sets, 0)
        const desc = plates.length ? plates.map((p) => `${REGION_INFO[p.region].label} ${round(p.sets)} sets`).join(', ') : 'rest'
        const Row = onDayClick && plates.length ? 'button' : 'div'
        return (
          <Row
            key={d}
            className={`bar ${training ? 'on' : 'off'}`}
            onClick={onDayClick && plates.length ? () => onDayClick(d) : undefined}
            aria-label={`${DAYS_LONG[d]}: ${desc}`}
            title={`${DAYS_LONG[d]}: ${desc}`}
          >
            <span className="bar-day">{label}</span>
            <span className="bar-shaft" aria-hidden />
            <span className="bar-collar" aria-hidden />
            <span className="bar-plates" aria-hidden>
              <AnimatePresence initial={false} mode="popLayout">
                {plates.map((p) => {
                  const g = REGION_INFO[p.region].group
                  // one plate per ~2 sets, like loading a real bar
                  const n = Math.max(1, Math.round(p.sets / perPlate))
                  const share = (p.sets / n / maxTotal).toFixed(4)
                  return (
                    <motion.span
                      key={p.region}
                      layout={!reduce}
                      className="plate-group"
                      initial={reduce ? { opacity: 0 } : { x: 140, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      exit={reduce ? { opacity: 0 } : { x: 160, opacity: 0, transition: { duration: 0.22, ease: 'easeIn' } }}
                      transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.7 }}
                    >
                      {Array.from({ length: n }, (_, k) => (
                        <span key={k} className={`plate ${g}`} style={{ width: `max(7px, calc(var(--room) * ${share} - 2px))` }}>
                          {k === 0 && size !== 'compact' ? <span className="plate-label">{REGION_INFO[p.region].label}</span> : <span className="plate-hub" />}
                        </span>
                      ))}
                    </motion.span>
                  )
                })}
              </AnimatePresence>
              {plates.length > 0 && <motion.span layout={!reduce} className="bar-clamp" />}
            </span>
            <span className="bar-sleeve" aria-hidden />
            {size !== 'compact' && (
              <span className="bar-total">
                {plates.length ? <><span className="num">{Math.round(total)}</span> sets</> : training ? '' : 'Rest'}
              </span>
            )}
          </Row>
        )
      })}
      {caption && <figcaption className="small muted">{caption}</figcaption>}
    </figure>
  )
}

export function Legend() {
  return (
    <p className="legend small">
      <span><span className="sw push" />Push: chest, shoulders, triceps</span>
      <span><span className="sw pull" />Pull: back, biceps</span>
      <span><span className="sw legs" />Legs: quads, hamstrings, glutes, calves</span>
      <span><span className="sw core" />Core: abs</span>
    </p>
  )
}

function round(x: number) { return Math.round(x * 10) / 10 }
