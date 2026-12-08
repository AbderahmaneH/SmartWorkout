import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PROFILE, planProgram } from './program'
import { hasGear, sessionPool } from './pool'
import { rng } from './rng'
import { sessionBudget } from './science'
import { astar, greedy, hillClimbing, runAlgorithm, simulatedAnnealing, type AlgorithmId } from './search'
import { SessionProblem } from './session'
import { dayDistance, planSplit } from './split'
import type { Exercise, Item, Profile } from './types'

const all: Exercise[] = JSON.parse(readFileSync(new URL('../../public/data/exercises.json', import.meta.url), 'utf8'))

function problem(n: number, budgetMin = 30, seed = 3) {
  const r = rng(seed)
  const pool = sessionPool(all, DEFAULT_PROFILE, ['chest', 'back', 'triceps'], r.next).slice(0, n)
  return new SessionProblem({ pool, targets: { chest: 5, back: 5, triceps: 3 }, budgetSec: budgetMin * 60, goal: 'hypertrophy', level: 'intermediate' })
}

/** brute force over every subset and set count (small pools only) */
function bruteForce(P: SessionProblem): number {
  let best = -Infinity
  const rec = (j: number, items: Item[]) => {
    if (j === P.n) { if (P.feasible(items)) best = Math.max(best, P.evaluate(items).score); return }
    rec(j + 1, items)
    for (const s of P.setOptions) {
      const next = [...items, { ex: j, sets: s }]
      if (P.feasible(next)) rec(j + 1, next)
    }
  }
  rec(0, [])
  return best
}

describe('dataset', () => {
  it('has the enriched fields on every record', () => {
    expect(all.length).toBeGreaterThan(870)
    for (const e of all) {
      expect(e.pattern).toBeTruthy()
      expect(Array.isArray(e.gear)).toBe(true)
      expect(e.staple).toBeGreaterThanOrEqual(0)
      expect(e.met).toBeGreaterThan(0)
    }
  })
})

describe('session search', () => {
  it('A* finds the true optimum on small pools (checked by brute force)', () => {
    for (const seed of [1, 2, 3, 4]) {
      const P = problem(8, 25, seed)
      const opt = bruteForce(P)
      const res = astar(P, { rng: rng(seed), budget: 100000 })
      expect(res.ev.score).toBeCloseTo(opt, 6)
    }
  })

  it('the upper bound never underestimates what any algorithm reaches', () => {
    const P = problem(30, 45)
    const root = P.upperBound([], -1)
    for (const id of ['greedy', 'hill', 'anneal', 'genetic', 'dfs'] as AlgorithmId[]) {
      const res = runAlgorithm(id, P, { rng: rng(7), budget: 8000 })
      expect(res.ev.score).toBeLessThanOrEqual(root + 1e-9)
    }
  })

  it('every algorithm returns a feasible session', () => {
    const P = problem(30, 40)
    for (const id of ['dfs', 'dls', 'greedy', 'astar', 'hill', 'anneal', 'genetic'] as AlgorithmId[]) {
      const res = runAlgorithm(id, P, { rng: rng(11), budget: 5000 })
      expect(P.feasible(res.items)).toBe(true)
      expect(new Set(res.items.map((x) => x.ex)).size).toBe(res.items.length)
    }
  })

  it('informed and local search beat uninformed DFS', () => {
    const P = problem(35, 50)
    const d = runAlgorithm('dfs', P, { rng: rng(5), budget: 5000 }).ev.score
    expect(greedy(P, { rng: rng(5) }).ev.score).toBeGreaterThan(d)
    expect(simulatedAnnealing(P, { rng: rng(5), budget: 20000 }).ev.score).toBeGreaterThan(d)
    expect(hillClimbing(P, { rng: rng(5), budget: 20000 }).ev.score).toBeGreaterThan(d)
  })
})

describe('weekly split (CSP)', () => {
  const cases: Partial<Profile>[] = [
    { days: [0, 2, 4] },
    { days: [0, 1, 3, 4], goal: 'strength' },
    { days: [0, 1, 2, 3, 4, 5], level: 'expert' },
    { days: [1, 4], minutes: 90 },
  ]
  for (const c of cases) {
    it(`respects recovery gaps for days ${c.days}`, () => {
      const p = { ...DEFAULT_PROFILE, ...c }
      const s = planSplit(p)
      const relaxedGap = s.relaxations.some((x) => x.includes('consecutive'))
      const byRegion = new Map<string, number[]>()
      for (const [d, regs] of Object.entries(s.assignment)) for (const r of regs) byRegion.set(r, [...(byRegion.get(r) ?? []), Number(d)])
      for (const [r, ds] of byRegion) {
        if (relaxedGap || r === 'abs' || r === 'calves') continue
        for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) expect(dayDistance(ds[i], ds[j])).toBeGreaterThanOrEqual(2)
      }
      // every major region is trained at least once
      expect(byRegion.size).toBeGreaterThanOrEqual(10)
    })
  }
})

describe('program', () => {
  it('fits the time, the equipment and the joints to avoid', () => {
    const p: Profile = { ...DEFAULT_PROFILE, gear: ['dumbbells', 'bench', 'pullupbar'], avoid: ['knees', 'shoulders'], minutes: 50, days: [0, 2, 5] }
    const prog = planProgram(all, p)
    const gear = new Set(p.gear)
    for (const s of prog.sessions) {
      expect(s.main.reduce((a, m) => a + m.seconds, 0)).toBeLessThanOrEqual(sessionBudget(p.goal, p.minutes) + 1)
      for (const m of s.main) {
        expect(hasGear(m.exercise, gear)).toBe(true)
        expect(m.exercise.joints.some((j) => p.avoid.includes(j))).toBe(false)
      }
    }
  })

  it('is deterministic for the same profile and changes with the seed', () => {
    const a = planProgram(all, DEFAULT_PROFILE)
    const b = planProgram(all, DEFAULT_PROFILE)
    const c = planProgram(all, { ...DEFAULT_PROFILE, seed: 2 })
    const names = (x: typeof a) => x.sessions.flatMap((s) => s.main.map((m) => m.exercise.id)).join()
    expect(names(a)).toBe(names(b))
    expect(names(a)).not.toBe(names(c))
  })
})
