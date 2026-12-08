// Benchmark: every search algorithm (and the 2nd-year v1 planner) on the same session
// problems, drawn from random but realistic user profiles.
//   npm run bench            -> prints a markdown table, writes src/data/bench.json
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { DEFAULT_PROFILE } from '../src/engine/program'
import { sessionPool } from '../src/engine/pool'
import { rng } from '../src/engine/rng'
import { exerciseSeconds, sessionBudget } from '../src/engine/science'
import { ALGORITHMS, runAlgorithm, type AlgorithmId } from '../src/engine/search'
import { SessionProblem } from '../src/engine/session'
import { planSplit } from '../src/engine/split'
import type { Exercise, Goal, Level, Profile, Region } from '../src/engine/types'
import { v1Fields, v1Plan } from '../src/engine/v1'

const all: Exercise[] = JSON.parse(readFileSync(new URL('../public/data/exercises.json', import.meta.url), 'utf8'))
const N = Number(process.env.N ?? 120)
const ALGS: AlgorithmId[] = ['dfs', 'dls', 'greedy', 'astar', 'hill', 'anneal', 'genetic']
const BUDGET: Record<AlgorithmId, number> = { dfs: 20000, dls: 20000, greedy: 0, astar: 1500, hill: 30000, anneal: 30000, genetic: 30000 }

const GEAR_PRESETS: Record<string, string[]> = {
  gym: DEFAULT_PROFILE.gear,
  homeDumbbells: ['dumbbells', 'bench', 'pullupbar', 'bands'],
  bodyweightBar: ['pullupbar', 'dipbars'],
  kettlebell: ['kettlebells', 'bands'],
}

const r = rng(20261208)
type Row = { alg: string; score: number; best: number; ms: number; evals: number; proven?: boolean; feasible: boolean }
const rows: Row[] = []
const v1Timing: { claimed: number; realistic: number; requested: number }[] = []
let instances = 0

for (let i = 0; i < N; i++) {
  const nDays = 2 + r.int(5)
  const days = [0, 1, 2, 3, 4, 5, 6].sort(() => r.next() - 0.5).slice(0, nDays).sort()
  const gearKey = r.pick(Object.keys(GEAR_PRESETS))
  const p: Profile = {
    ...DEFAULT_PROFILE,
    goal: r.pick<Goal>(['strength', 'hypertrophy', 'endurance']),
    level: r.pick<Level>(['beginner', 'intermediate', 'expert']),
    days,
    minutes: r.pick([30, 45, 60, 75, 90]),
    gear: GEAR_PRESETS[gearKey],
    avoid: r.next() < 0.2 ? [r.pick(['knees', 'lowerback', 'shoulders'] as const)] : [],
    seed: i,
  }
  const split = planSplit(p)
  const day = r.pick(days.filter((d) => split.assignment[d]?.length))
  if (day === undefined) continue
  const regions = split.assignment[day]
  const targets: Partial<Record<Region, number>> = {}
  for (const reg of regions) targets[reg] = split.perSession[reg]
  const pool = sessionPool(all, p, regions, r.next)
  const budgetSec = sessionBudget(p.goal, p.minutes)
  const make = (pl: Exercise[]) => new SessionProblem({ pool: pl, targets, budgetSec, goal: p.goal, level: p.level })
  instances++

  const results: Row[] = []
  for (const alg of ALGS) {
    const P = make(pool)
    const t = performance.now()
    const res = runAlgorithm(alg, P, { rng: rng(i * 31 + 7), budget: BUDGET[alg] || undefined })
    results.push({
      alg, score: res.ev.score, best: 0, ms: performance.now() - t, evals: P.evaluations,
      proven: alg === 'astar' ? res.stats.bound !== undefined && res.stats.bound - res.ev.score < 1e-6 : undefined,
      feasible: P.feasible(res.items),
    })
  }
  // v1: its own filter + DFS + fixed 3 sets, scored with the same objective
  const t = performance.now()
  const v1 = v1Plan(all, p.gear, p.level, regions, p.minutes * 60)
  const v1ms = performance.now() - t
  const Pv1 = make(v1.length ? v1 : pool.slice(0, 1))
  const items = v1.map((_, k) => ({ ex: k, sets: 3 }))
  const ev = Pv1.evaluate(items)
  results.push({ alg: 'v1', score: v1.length ? ev.score : 0, best: 0, ms: v1ms, evals: 0, feasible: v1.length > 0 && Pv1.feasible(items) })
  if (v1.length)
    v1Timing.push({
      claimed: v1.reduce((a, e) => a + v1Fields(e).duration, 0) / 60,
      realistic: v1.reduce((a, e) => a + exerciseSeconds(e, 3, p.goal), 0) / 60,
      requested: p.minutes,
    })

  const best = Math.max(...results.filter((x) => x.alg !== 'v1').map((x) => x.score))
  for (const x of results) rows.push({ ...x, best })
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)
const summary = [...ALGS, 'v1' as const].map((alg) => {
  const rs = rows.filter((x) => x.alg === alg)
  return {
    id: alg,
    name: alg === 'v1' ? 'v1 planner (2024)' : ALGORITHMS[alg as AlgorithmId].name,
    family: alg === 'v1' ? 'Original' : ALGORITHMS[alg as AlgorithmId].family,
    score: round(mean(rs.map((x) => x.score))),
    ofBest: round(100 * mean(rs.map((x) => (x.best > 0 ? Math.max(0, x.score) / x.best : 0)))),
    hitBest: round(100 * mean(rs.map((x) => (x.score >= x.best - 0.05 ? 1 : 0)))),
    ms: round(mean(rs.map((x) => x.ms))),
    evals: Math.round(mean(rs.map((x) => x.evals))),
    feasible: round(100 * mean(rs.map((x) => (x.feasible ? 1 : 0)))),
    proven: alg === 'astar' ? round(100 * mean(rs.map((x) => (x.proven ? 1 : 0)))) : undefined,
  }
})
const timing = {
  claimedMin: round(mean(v1Timing.map((x) => x.claimed))),
  realisticMin: round(mean(v1Timing.map((x) => x.realistic))),
  requestedMin: round(mean(v1Timing.map((x) => x.requested))),
  overBudget: round(100 * mean(v1Timing.map((x) => (x.realistic > x.requested ? 1 : 0)))),
}

const out = { instances, generated: new Date().toISOString().slice(0, 10), summary, v1Timing: timing }
mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true })
writeFileSync(new URL('../src/data/bench.json', import.meta.url), JSON.stringify(out, null, 2))

console.log(`\n${instances} session problems\n`)
console.log('| Algorithm | Family | Mean score | % of best found | Hit best | Mean time | Evaluations | Feasible |')
console.log('|---|---|---:|---:|---:|---:|---:|---:|')
for (const s of summary)
  console.log(`| ${s.name} | ${s.family} | ${s.score} | ${s.ofBest}% | ${s.hitBest}% | ${s.ms} ms | ${s.evals.toLocaleString('en')} | ${s.feasible}% |`)
console.log(`\nA* proved optimality on ${summary.find((s) => s.id === 'astar')!.proven}% of problems.`)
console.log(`v1 timing: claimed ${timing.claimedMin} min, realistic ${timing.realisticMin} min, requested ${timing.requestedMin} min; over budget ${timing.overBudget}%`)

function round(x: number) { return Math.round(x * 10) / 10 }
