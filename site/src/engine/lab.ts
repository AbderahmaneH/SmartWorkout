// Builds one day's session problem from a profile, for the algorithm lab.
import { sessionPool } from './pool'
import { hashString, rng } from './rng'
import { sessionBudget } from './science'
import { ALGORITHMS, runAlgorithm, type AlgorithmId } from './search'
import { SessionProblem } from './session'
import { planSplit } from './split'
import type { Exercise, Profile, Region, SearchStats } from './types'

export interface LabRun {
  id: AlgorithmId
  stats: SearchStats
  evaluations: number
  exercises: { name: string; id: string; sets: number; img: boolean }[]
  coverage: number
  minutes: number
}

export function dayProblem(all: Exercise[], p: Profile, day: number) {
  const split = planSplit(p)
  const regions: Region[] = split.assignment[day] ?? []
  const targets: Partial<Record<Region, number>> = {}
  for (const r of regions) targets[r] = split.perSession[r]
  const r = rng(hashString(`${day}:${p.seed}`))
  const pool = sessionPool(all, p, regions, r.next)
  const budgetSec = sessionBudget(p.goal, p.minutes)
  return { split, regions, targets, pool, budgetSec }
}

export function runLab(all: Exercise[], p: Profile, day: number, onRun: (run: LabRun) => void, budgetScale = 1) {
  const { regions, targets, pool, budgetSec } = dayProblem(all, p, day)
  const budgets: Record<AlgorithmId, number> = { dfs: 20000, dls: 20000, greedy: 0, astar: 1500, hill: 30000, anneal: 30000, genetic: 30000 }
  for (const id of Object.keys(ALGORITHMS) as AlgorithmId[]) {
    const P = new SessionProblem({ pool, targets, budgetSec, goal: p.goal, level: p.level })
    const res = runAlgorithm(id, P, { rng: rng(p.seed * 97 + day), budget: Math.round(budgets[id] * budgetScale) || undefined })
    onRun({
      id,
      stats: res.stats,
      evaluations: P.evaluations,
      exercises: res.items.map((it) => ({ name: pool[it.ex].name, id: pool[it.ex].id, sets: it.sets, img: pool[it.ex].img })),
      coverage: res.ev.coverage,
      minutes: Math.round(res.ev.seconds / 60),
    })
  }
  return { regions, targets, poolSize: pool.length, budgetMin: Math.round(budgetSec / 60) }
}
