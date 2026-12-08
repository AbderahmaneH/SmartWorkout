// Weekly split as a constraint satisfaction problem.
//
// Variables   one per (region, k-th session of the week), e.g. chest#1, chest#2
// Domains     the weekdays the person can train
// Hard        - sessions of the same region at least `gap` days apart (48 h for big muscles),
//               counted around the week (Sunday -> Monday is 1 day)
//             - the work placed on a day fits the session length
// Soft        balanced days, coherent days (upper/lower or push/pull/legs once there are
//             enough days), no back-to-back leg days, sessions spread out evenly
//
// Solved with backtracking + MRV + forward checking + least-constraining-value ordering,
// continued as branch-and-bound on the soft cost. If the problem is over-constrained, a
// relaxation ladder loosens it step by step and reports what it had to give up.
import { MAJOR, PER_SESSION_CAP, REGION_INFO, GOAL_INFO, sessionBudget, weeklyTarget } from './science'
import type { Goal, Profile, Region, SplitEvent, SplitResult } from './types'

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function dayDistance(a: number, b: number): number {
  const d = Math.abs(a - b)
  return Math.min(d, 7 - d)
}

/** Typical seconds per direct set including amortised setup, used for day capacity. */
function avgSetSeconds(goal: Goal): number {
  const g = GOAL_INFO[goal]
  const reps = (g.repsMain[0] + g.repsMain[1] + g.repsAcc[0] + g.repsAcc[1]) / 4
  return reps * 2.9 + (g.restMain + g.restAcc) / 2 + 12
}

interface Var { region: Region; k: number; load: number; gap: number }

interface CspInput {
  days: number[]
  vars: Var[]
  capacity: number
  goalSplit: 'full' | 'upperlower' | 'ppl'
  budgetNodes: number
}

function groupOf(r: Region, mode: CspInput['goalSplit']): string {
  const g = REGION_INFO[r].group
  if (g === 'core') return 'core'
  if (mode === 'upperlower') return g === 'legs' ? 'legs' : 'upper'
  return g
}

function solveCsp(inp: CspInput) {
  const { days, vars, capacity } = inp
  const n = vars.length
  const assign: number[] = new Array(n).fill(-1)
  const load = new Map<number, number>(days.map((d) => [d, 0]))
  const trace: SplitEvent[] = []
  let nodes = 0, backtracks = 0
  let best: number[] | null = null
  let bestCost = Infinity
  const record = (e: SplitEvent) => { if (trace.length < 900) trace.push(e) }

  const consistent = (v: number, d: number): boolean => {
    const x = vars[v]
    if ((load.get(d) ?? 0) + x.load > capacity + 1e-9) return false
    for (let u = 0; u < n; u++) {
      if (assign[u] < 0 || vars[u].region !== x.region) continue
      if (dayDistance(assign[u], d) < x.gap) return false
      // symmetry breaking: k-th session of a region comes before the (k+1)-th
      if (vars[u].k < x.k && assign[u] >= d) return false
      if (vars[u].k > x.k && assign[u] <= d) return false
    }
    return true
  }

  // soft cost of a (possibly partial) assignment; the monotone parts only, unless complete
  const cost = (complete: boolean): number => {
    let c = 0
    const byDay = new Map<number, Region[]>(days.map((d) => [d, []]))
    for (let v = 0; v < n; v++) if (assign[v] >= 0) byDay.get(assign[v])!.push(vars[v].region)
    if (inp.goalSplit !== 'full') {
      for (const [, regs] of byDay) {
        const groups = new Set(regs.map((r) => groupOf(r, inp.goalSplit)).filter((g) => g !== 'core'))
        c += 3 * Math.max(0, groups.size - 1)
      }
    }
    // back-to-back heavy leg days
    for (const d of days) {
      const next = (d + 1) % 7
      if (!byDay.has(next)) continue
      const legsHere = byDay.get(d)!.some((r) => r === 'quads' || r === 'hamstrings')
      const legsNext = byDay.get(next)!.some((r) => r === 'quads' || r === 'hamstrings')
      if (legsHere && legsNext) c += 1.5
    }
    // evenly spread repeats: 2 days apart is allowed, 3+ is nicer
    for (let v = 0; v < n; v++) {
      if (assign[v] < 0) continue
      for (let u = v + 1; u < n; u++) {
        if (assign[u] < 0 || vars[u].region !== vars[v].region) continue
        if (dayDistance(assign[u], assign[v]) === 2 && vars[v].gap >= 2) c += 0.4
      }
    }
    if (complete) {
      const loads = days.map((d) => load.get(d)!)
      const mean = loads.reduce((a, b) => a + b, 0) / loads.length
      for (const l of loads) {
        c += (8 * (l - mean) ** 2) / Math.max(1, mean * mean)
        if (l < 0.3 * capacity) c += 6 // a day the person chose to train but barely trains
      }
    }
    return c
  }

  const recurse = (depth: number): void => {
    if (nodes >= inp.budgetNodes) return
    nodes++
    if (depth === n) {
      const c = cost(true)
      if (c < bestCost - 1e-9) {
        bestCost = c
        best = [...assign]
        record({ t: 'solution', cost: Math.round(c * 100) / 100 })
      }
      return
    }
    if (cost(false) >= bestCost) { backtracks++; return } // bound
    // MRV: the unassigned variable with the fewest consistent days (ties: heavier load first)
    let pick = -1, pickVals: number[] = []
    for (let v = 0; v < n; v++) {
      if (assign[v] >= 0) continue
      const vals = days.filter((d) => consistent(v, d))
      if (vals.length === 0) { backtracks++; return } // forward check: dead end
      if (pick < 0 || vals.length < pickVals.length || (vals.length === pickVals.length && vars[v].load > vars[pick].load)) {
        pick = v; pickVals = vals
      }
    }
    // LCV-style ordering: try the day that adds the least soft cost and keeps loads low
    const scored = pickVals.map((d) => {
      assign[pick] = d; load.set(d, load.get(d)! + vars[pick].load)
      const s = cost(false) + 0.02 * load.get(d)!
      assign[pick] = -1; load.set(d, load.get(d)! - vars[pick].load)
      return { d, s }
    }).sort((a, b) => a.s - b.s)
    for (const { d } of scored) {
      assign[pick] = d
      load.set(d, load.get(d)! + vars[pick].load)
      record({ t: 'assign', region: vars[pick].region, day: d })
      recurse(depth + 1)
      assign[pick] = -1
      load.set(d, load.get(d)! - vars[pick].load)
      record({ t: 'unassign', region: vars[pick].region, day: d })
      if (nodes >= inp.budgetNodes) return
    }
    backtracks++
  }
  recurse(0)
  return { best: best as number[] | null, bestCost, nodes, backtracks, trace }
}

export function planSplit(p: Profile): SplitResult & { targets: Partial<Record<Region, number>> } {
  const t0 = performance.now()
  const days = [...p.days].sort((a, b) => a - b)
  const D = days.length
  const relaxations: string[] = []
  const regions = MAJOR.filter((r) => (p.emphasis[r] ?? 1) > 0)
  let targets: Partial<Record<Region, number>> = {}
  for (const r of regions) targets[r] = weeklyTarget(p.goal, p.level, r, p.emphasis[r] ?? 1)

  const capacity = sessionBudget(p.goal, p.minutes) / avgSetSeconds(p.goal)
  const direct = (r: Region) => (targets[r] ?? 0) * REGION_INFO[r].directShare
  const totalDirect = regions.reduce((a, r) => a + direct(r), 0)
  let volumeScale = 1
  if (totalDirect > capacity * D) {
    volumeScale = (capacity * D) / totalDirect
    const scaled: Partial<Record<Region, number>> = {}
    for (const r of regions) scaled[r] = (targets[r] ?? 0) * volumeScale
    targets = scaled
    relaxations.push(
      `${D} × ${p.minutes} min fits about ${Math.round(volumeScale * 100)}% of the recommended weekly volume, so every muscle's target was scaled down to match. Adding a day or ${p.minutes < 90 ? 15 : 10} minutes per session would close the gap.`,
    )
  }

  const goalSplit: CspInput['goalSplit'] = D <= 3 ? 'full' : D === 4 ? 'upperlower' : 'ppl'

  const build = (gapRelax: boolean, singleFreq: boolean): Var[] => {
    const vars: Var[] = []
    for (const r of regions) {
      const V = targets[r] ?? 0
      let f = D === 1 ? 1 : Math.max(2, Math.ceil(V / PER_SESSION_CAP))
      if (V < 3 || singleFreq) f = 1
      f = Math.min(f, D)
      const gap = gapRelax ? 1 : REGION_INFO[r].gap
      for (let k = 0; k < f; k++) vars.push({ region: r, k, load: (V * REGION_INFO[r].directShare) / f, gap })
    }
    return vars
  }

  const ladder: { gap: boolean; single: boolean; cap: number; note?: string }[] = [
    { gap: false, single: false, cap: 1.1 },
    { gap: false, single: false, cap: 1.2 },
    { gap: true, single: false, cap: 1.12, note: 'Your training days are close together, so some muscles are trained on consecutive days. Keep those sessions a little lighter.' },
    { gap: true, single: true, cap: 1.25, note: 'Each muscle is trained once a week. Two sessions per muscle would work better if you can spread your days out.' },
  ]
  let solved: ReturnType<typeof solveCsp> | null = null
  let vars: Var[] = []
  for (const step of ladder) {
    vars = build(step.gap, step.single)
    solved = solveCsp({ days, vars, capacity: capacity * step.cap, goalSplit, budgetNodes: 25000 })
    if (solved.best) {
      if (step.note) relaxations.push(step.note)
      break
    }
  }
  const assignment: Record<number, Region[]> = {}
  for (const d of days) assignment[d] = []
  const frequency: Partial<Record<Region, number>> = {}
  if (solved?.best) {
    solved.best.forEach((d, v) => {
      if (!assignment[d].includes(vars[v].region)) assignment[d].push(vars[v].region)
      frequency[vars[v].region] = (frequency[vars[v].region] ?? 0) + 1
    })
  }
  const perSession: Partial<Record<Region, number>> = {}
  for (const r of regions) if (frequency[r]) perSession[r] = (targets[r] ?? 0) / frequency[r]!

  return {
    assignment,
    perSession,
    frequency,
    targets,
    cost: solved ? Math.round(solved.bestCost * 100) / 100 : Infinity,
    nodes: solved?.nodes ?? 0,
    backtracks: solved?.backtracks ?? 0,
    ms: Math.round((performance.now() - t0) * 100) / 100,
    trace: solved?.trace ?? [],
    relaxations,
    volumeScale,
  }
}

export { DAY_NAMES }
