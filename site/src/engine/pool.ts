// Filtering the 880 exercises down to what a given person can and should do.
import { LEVEL_RANK, MINOR } from './science'
import type { Exercise, Goal, Profile, Region } from './types'

export function hasGear(e: Exercise, gear: Set<string>): boolean {
  return e.gear.every((req) => req.split('|').some((g) => gear.has(g)))
}

/** Usable for the main part of a session (not warm-up / cool-down). */
export function usable(e: Exercise, p: Profile): boolean {
  const gear = new Set(p.gear)
  if (!hasGear(e, gear)) return false
  if (e.joints.some((j) => p.avoid.includes(j))) return false
  const gap = LEVEL_RANK[e.level] - LEVEL_RANK[p.level]
  // One level above is allowed for well-known lifts (they carry a penalty in the objective).
  if (gap > 1 || (gap === 1 && e.staple < 0.7)) return false
  if (e.role === 'warmup' || e.role === 'cooldown') return false
  if (e.role === 'conditioning') return false
  if (e.role === 'strongman' && !(p.level === 'expert' && p.goal === 'strength')) return false
  if (e.role === 'power') {
    // Olympic lifts need coaching; plyometrics suit conditioning; KB swings are fine for most.
    const isOly = e.category === 'olympic weightlifting'
    if (isOly && p.level !== 'expert') return false
    if (e.pattern === 'jump' || e.pattern === 'throw') return p.goal !== 'hypertrophy' && p.level !== 'beginner'
  }
  if (e.pattern === 'neck' || e.pattern === 'grip') return false
  if (e.regions.length === 0) return false
  return true
}

/** One-line value of an exercise before any context (used for ranking candidates). */
export function priorValue(e: Exercise, goal: Goal): number {
  let v = e.staple
  if (e.mechanic === 'compound' && e.role === 'main') v += goal === 'strength' ? 0.3 : 0.18
  if (goal === 'strength' && e.equipment === 'barbell' && e.role === 'main') v += 0.15
  if (goal === 'endurance' && (e.equipment === 'body only' || e.equipment === 'kettlebells')) v += 0.08
  if (e.static && goal === 'strength') v -= 0.1
  return v
}

/**
 * Candidate pool for one session: exercises whose primary region is trained that day.
 * Keeps the best few per (region, pattern) so the search space stays meaningful.
 */
export function sessionPool(all: Exercise[], p: Profile, regions: Region[], jitter: () => number): Exercise[] {
  const allowed = new Set<Region>([...regions])
  const buckets = new Map<string, { e: Exercise; v: number }[]>()
  for (const e of all) {
    if (!usable(e, p)) continue
    const prim = e.regions.filter((r) => !MINOR.includes(r))
    if (prim.length === 0 || !prim.every((r) => allowed.has(r))) continue
    const v = priorValue(e, p.goal) + jitter() * 0.12
    const key = `${prim[0]}:${e.pattern}`
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key)!.push({ e, v })
  }
  const perRegion = new Map<Region, { e: Exercise; v: number }[]>()
  for (const [key, list] of buckets) {
    list.sort((a, b) => b.v - a.v)
    const r = key.split(':')[0] as Region
    if (!perRegion.has(r)) perRegion.set(r, [])
    perRegion.get(r)!.push(...list.slice(0, 3))
  }
  const out: { e: Exercise; v: number }[] = []
  for (const [, list] of perRegion) {
    list.sort((a, b) => b.v - a.v)
    out.push(...list.slice(0, 7))
  }
  out.sort((a, b) => b.v - a.v)
  return out.map((x) => x.e)
}
