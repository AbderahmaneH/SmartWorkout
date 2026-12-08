// The session-composition problem.
//
// Given the regions trained on a day, a target number of effective sets for each
// region and a time budget, choose exercises and set counts that maximise
//
//   100 * (0.66 * coverage + 0.15 * quality + 0.13 * compounds + 0.06 * time used)
//       - 7 * redundant pairs - level/repeat penalties - equipment-station penalty
//
// coverage   weighted fraction of each region's set target that is met
//            (secondary muscles count half; going far past the target is penalised)
// quality    set-weighted "staple" score: prefers exercises coaches actually programme
// compounds  share of the big regions that get at least one multi-joint lift
// time used  fraction of the available time the session fills (a small nudge, not a goal)
//
// Hard constraints: total time <= budget, at most MAX_EXERCISES, set counts from the goal.
import { MINOR, exerciseSeconds, isMain, LEVEL_RANK, secPerSet, GOAL_INFO } from './science'
import type { Exercise, Goal, Item, Level, Region } from './types'

export const MAX_EXERCISES = 8
const COMPOUND_REGIONS: Region[] = ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes']

export interface SessionInput {
  pool: Exercise[]
  targets: Partial<Record<Region, number>>
  budgetSec: number
  goal: Goal
  level: Level
  usedBefore?: Set<string>
}

export interface Evaluation {
  score: number
  seconds: number
  coverage: number
  quality: number
  compound: number
  timeUse: number
  penalty: number
}

export class SessionProblem {
  readonly n: number
  readonly m: number
  readonly regions: Region[]
  readonly t: number[]
  readonly w: number[]
  readonly contrib: Float64Array[] // [ex][region]
  readonly rate: number[] // coverage gained per second of sets (optimistic)
  readonly sps: number[]
  readonly setup: number[]
  readonly staple: number[]
  readonly mainCovers: number[][] // compound-region indices a main lift covers
  readonly patternKey: string[]
  readonly station: string[]
  readonly perSetPenalty: number[]
  readonly fixedPenalty: number[]
  readonly setOptions: number[]
  readonly compoundIdx: number[]
  readonly budget: number
  evaluations = 0
  readonly input: SessionInput

  constructor(input: SessionInput) {
    this.input = input
    const { pool, targets, goal, level } = input
    this.regions = (Object.keys(targets) as Region[]).filter((r) => (targets[r] ?? 0) > 0)
    this.n = pool.length
    this.m = this.regions.length
    this.t = this.regions.map((r) => targets[r]!)
    const tSum = this.t.reduce((a, b) => a + b, 0) || 1
    this.w = this.t.map((x) => x / tSum)
    this.budget = input.budgetSec
    this.setOptions = GOAL_INFO[goal].sets
    this.compoundIdx = this.regions.map((r, i) => (COMPOUND_REGIONS.includes(r) ? i : -1)).filter((i) => i >= 0)

    this.contrib = pool.map((e) => {
      const row = new Float64Array(this.m)
      this.regions.forEach((r, i) => {
        if (e.regions.includes(r)) row[i] = 1
        else if (e.regions2.includes(r)) row[i] = 0.5
      })
      return row
    })
    this.sps = pool.map((e) => secPerSet(e, goal))
    this.setup = pool.map((e) => exerciseSeconds(e, 0, goal))
    this.rate = pool.map((_, j) => {
      let g = 0
      for (let i = 0; i < this.m; i++) g += (this.w[i] * this.contrib[j][i]) / this.t[i]
      return g / this.sps[j]
    })
    // "quality" = how standard the lift is, adjusted for the goal
    const loaded = pool.some((e) => e.equipment === 'barbell' || e.equipment === 'dumbbell')
    this.staple = pool.map((e) => {
      let q = e.staple
      if (goal === 'strength' && loaded && e.equipment === 'body only' && e.level === 'beginner' && e.pattern !== 'vpull') q -= 0.3
      if (goal === 'strength' && e.equipment === 'barbell' && isMain(e)) q += 0.1
      if (goal === 'endurance' && e.role === 'power') q -= 0.1
      return Math.max(0, Math.min(1, q))
    })
    this.mainCovers = pool.map((e) =>
      isMain(e) && e.mechanic === 'compound' ? this.compoundIdx.filter((i) => e.regions.includes(this.regions[i])) : [],
    )
    this.patternKey = pool.map((e) => `${e.pattern}:${e.regions.filter((r) => !MINOR.includes(r))[0] ?? ''}`)
    this.station = pool.map((e) => (e.equipment === 'body only' ? '' : e.equipment))
    this.perSetPenalty = pool.map((e) => (LEVEL_RANK[e.level] > LEVEL_RANK[level] ? 0.6 : 0))
    this.fixedPenalty = pool.map((e) => (input.usedBefore?.has(e.id) ? 3 : 0))
  }

  seconds(items: Item[]): number {
    let s = 0
    for (const it of items) s += this.setup[it.ex] + it.sets * this.sps[it.ex]
    return s
  }

  feasible(items: Item[]): boolean {
    return items.length <= MAX_EXERCISES && this.seconds(items) <= this.budget
  }

  /** Full objective. */
  evaluate(items: Item[]): Evaluation {
    this.evaluations++
    const stim = new Float64Array(this.m)
    let sets = 0, qual = 0, penalty = 0, seconds = 0
    const covered = new Set<number>()
    const patterns = new Map<string, number>()
    const stations = new Set<string>()
    for (const it of items) {
      const j = it.ex
      const row = this.contrib[j]
      for (let i = 0; i < this.m; i++) stim[i] += row[i] * it.sets
      sets += it.sets
      qual += this.staple[j] * it.sets
      for (const c of this.mainCovers[j]) covered.add(c)
      const pk = this.patternKey[j]
      const seen = patterns.get(pk) ?? 0
      penalty += 7 * seen // each earlier item with the same pattern+region is a redundant pair
      patterns.set(pk, seen + 1)
      if (this.station[j]) stations.add(this.station[j])
      penalty += this.perSetPenalty[j] * it.sets + this.fixedPenalty[j]
      seconds += this.setup[j] + it.sets * this.sps[j]
    }
    penalty += 1.2 * Math.max(0, stations.size - 3)
    let coverage = 0
    for (let i = 0; i < this.m; i++) coverage += this.w[i] * phi(stim[i] / this.t[i])
    const quality = sets > 0 ? qual / sets : 0
    const compound = this.compoundIdx.length ? covered.size / this.compoundIdx.length : 1
    const timeUse = Math.min(1, seconds / this.budget)
    const score = 100 * (0.66 * coverage + 0.15 * quality + 0.13 * compound + 0.06 * timeUse) - penalty
    return { score, seconds, coverage, quality, compound, timeUse, penalty }
  }

  /**
   * Admissible upper bound on the best score reachable by *adding* items whose
   * pool index is greater than `after` (tree-search formulation). Never underestimates.
   */
  upperBound(items: Item[], after: number, ev?: Evaluation): number {
    const e = ev ?? this.evaluate(items)
    const remainingSec = this.budget - e.seconds
    const slots = MAX_EXERCISES - items.length
    if (slots <= 0 || remainingSec <= 0) return e.score
    // coverage: current value + the most that remaining time could add, ignoring setup time
    const stim = new Float64Array(this.m)
    for (const it of items) for (let i = 0; i < this.m; i++) stim[i] += this.contrib[it.ex][i] * it.sets
    let deficit = 0
    for (let i = 0; i < this.m; i++) deficit += this.w[i] * Math.max(0, 1 - stim[i] / this.t[i])
    let maxRate = 0, maxStaple = 0
    const coverable = new Set<number>()
    const minSets = this.setOptions[0]
    for (let j = after + 1; j < this.n; j++) {
      if (this.setup[j] + minSets * this.sps[j] > remainingSec) continue
      if (this.rate[j] > maxRate) maxRate = this.rate[j]
      if (this.staple[j] > maxStaple) maxStaple = this.staple[j]
      for (const c of this.mainCovers[j]) coverable.add(c)
    }
    const covGain = Math.min(deficit, maxRate * remainingSec)
    const qualUB = Math.max(e.quality, maxStaple)
    const cur = new Set<number>()
    for (const it of items) for (const c of this.mainCovers[it.ex]) cur.add(c)
    for (const c of coverable) cur.add(c)
    const compUB = this.compoundIdx.length ? cur.size / this.compoundIdx.length : 1
    return 100 * (0.66 * (e.coverage + covGain) + 0.15 * qualUB + 0.13 * compUB + 0.06) - e.penalty
  }

  /** Children in the canonical tree: add one exercise with a larger index. */
  children(items: Item[], after: number, secondsUsed: number): { item: Item; idx: number }[] {
    if (items.length >= MAX_EXERCISES) return []
    const out: { item: Item; idx: number }[] = []
    for (let j = after + 1; j < this.n; j++) {
      for (const s of this.setOptions) {
        if (secondsUsed + this.setup[j] + s * this.sps[j] <= this.budget) out.push({ item: { ex: j, sets: s }, idx: j })
      }
    }
    return out
  }
}

/** Reward for reaching a fraction x of the target: linear up to 1, flat to 1.25, then declining. */
export function phi(x: number): number {
  if (x <= 1) return x
  if (x <= 1.25) return 1
  return Math.max(-0.5, 1 - 1.5 * (x - 1.25))
}

export function canonical(items: Item[]): Item[] {
  return [...items].sort((a, b) => a.ex - b.ex)
}
