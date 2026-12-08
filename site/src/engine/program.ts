// Builds a full program: weekly split (CSP) -> one optimised session per training day
// (search portfolio) -> warm-up, cool-down, conditioning -> weekly stats -> 4-week block.
import { hasGear, sessionPool, usable } from './pool'
import { hashString, rng } from './rng'
import {
  MAJOR, MINOR, REGION_INFO, cooldownSeconds, exerciseSeconds, finisherSeconds, isMain, kcal, repsLabel, restFor,
  sessionBudget, targetBand, warmupSeconds,
} from './science'
import { SessionProblem } from './session'
import { astar, greedy, hillClimbing, simulatedAnnealing, type SearchResult } from './search'
import { planSplit } from './split'
import type { Exercise, PlannedExercise, Profile, Program, Region, Session, WeekBlock } from './types'

export const DEFAULT_PROFILE: Profile = {
  level: 'intermediate',
  goal: 'hypertrophy',
  days: [0, 1, 3, 4],
  minutes: 60,
  gear: ['barbell', 'dumbbells', 'bench', 'cable', 'machines', 'pullupbar', 'dipbars', 'ezbar', 'kettlebells', 'bands', 'abwheel', 'box', 'swissball', 'medball', 'foamroller', 'jumprope'],
  emphasis: {},
  avoid: [],
  bodyweightKg: 70,
  seed: 1,
}

export const WEEKS: WeekBlock[] = [
  { week: 1, label: 'Base', rir: '3 reps in reserve', setFactor: 1, extraSetOnFirst: false },
  { week: 2, label: 'Build', rir: '2 reps in reserve', setFactor: 1, extraSetOnFirst: false },
  { week: 3, label: 'Push', rir: '1 rep in reserve', setFactor: 1, extraSetOnFirst: true },
  { week: 4, label: 'Deload', rir: '4+ reps in reserve, lighter loads', setFactor: 0.6, extraSetOnFirst: false },
]

const PATTERN_ORDER: Record<string, number> = { squat: 0, hinge: 1, hpush: 2, vpull: 3, hpull: 4, vpush: 5 }

function orderRank(e: Exercise): number {
  if (e.role === 'power') return 0
  if (e.pattern === 'flexion' || e.pattern === 'antiext' || e.pattern === 'rotation') return 6
  if (isMain(e) && e.equipment === 'barbell') return 1
  if (isMain(e)) return 2
  if (e.mechanic === 'compound') return 3
  if (e.pattern === 'calf') return 5
  return 4
}

const PARTNER = /partner/i

function pickWarmup(all: Exercise[], p: Profile, regions: Region[], r: ReturnType<typeof rng>): Exercise[] {
  const gear = new Set(p.gear)
  const lower = regions.some((x) => REGION_INFO[x].group === 'legs')
  const upper = regions.some((x) => REGION_INFO[x].group === 'push' || REGION_INFO[x].group === 'pull')
  const drills = all.filter((e) => e.pattern === 'mobility' && hasGear(e, gear) && !e.steps.some((s) => PARTNER.test(s)))
  const score = (e: Exercise) => {
    const g = e.regions.map((x) => REGION_INFO[x]?.group)
    let s = e.staple + r.next() * 0.3
    if (lower && g.includes('legs')) s += 0.5
    if (upper && (g.includes('push') || g.includes('pull'))) s += 0.5
    if (/world's greatest|inchworm/i.test(e.name)) s += 0.4
    return s
  }
  const picked = drills.map((e) => ({ e, s: score(e) })).sort((a, b) => b.s - a.s).slice(0, 3).map((x) => x.e)
  const jacks = all.find((e) => e.id === 'Jumping_Jacks')
  return jacks && !p.avoid.includes('knees') ? [jacks, ...picked.slice(0, 2)] : picked
}

function pickCooldown(all: Exercise[], p: Profile, regions: Region[], r: ReturnType<typeof rng>): Exercise[] {
  const gear = new Set(p.gear)
  const out: Exercise[] = []
  for (const reg of regions.slice(0, 3)) {
    const options = all.filter(
      (e) => e.pattern === 'stretch' && e.regions.includes(reg) && hasGear(e, gear) && !e.steps.some((s) => PARTNER.test(s)) && !out.includes(e),
    )
    if (options.length) out.push(options.sort((a, b) => b.staple + r.next() * 0.2 - a.staple)[0])
    if (out.length >= 2) break
  }
  return out
}

function pickFinisher(all: Exercise[], p: Profile, r: ReturnType<typeof rng>): Exercise | undefined {
  const gear = new Set(p.gear)
  const options = all.filter(
    (e) => (e.role === 'conditioning' || e.pattern === 'jump') && hasGear(e, gear) && !e.joints.some((j) => p.avoid.includes(j)) && e.level !== 'expert',
  )
  return options.sort((a, b) => b.staple + r.next() * 0.25 - (a.staple + r.next() * 0.25))[0]
}

export function planned(e: Exercise, sets: number, p: Profile): PlannedExercise {
  return {
    exercise: e,
    sets,
    reps: repsLabel(e, p.goal),
    restSec: restFor(e, p.goal),
    seconds: exerciseSeconds(e, sets, p.goal),
  }
}

export interface PlanOptions {
  /** run every algorithm per day and keep the best (default: portfolio of three) */
  portfolio?: ('greedy' | 'astar' | 'hill' | 'anneal')[]
}

export function planProgram(all: Exercise[], profile: Profile, opts: PlanOptions = {}): Program {
  const p = profile
  const seed = hashString(JSON.stringify({ ...p, seed: undefined })) ^ p.seed
  const r = rng(seed)
  const split = planSplit(p)
  const used = new Set<string>()
  const sessions: Session[] = []
  const notes = [...split.relaxations]
  const budget = sessionBudget(p.goal, p.minutes)
  const portfolio = opts.portfolio ?? ['greedy', 'astar', 'hill', 'anneal']
  const done = new Map<Region, number>()
  const sessionsLeft = new Map<Region, number>(Object.entries(split.frequency) as [Region, number][])

  for (const day of [...p.days].sort((a, b) => a - b)) {
    const regions = (split.assignment[day] ?? []).slice().sort((a, b) => (split.perSession[b] ?? 0) - (split.perSession[a] ?? 0))
    if (!regions.length) continue
    // adaptive targets: what the week still needs for this region, spread over its remaining
    // sessions (secondary work from earlier days counts, so shoulders don't pile up)
    const targets: Partial<Record<Region, number>> = {}
    for (const reg of regions) {
      const left = Math.max(1, sessionsLeft.get(reg) ?? 1)
      const need = ((split.targets[reg] ?? 0) - (done.get(reg) ?? 0)) / left
      targets[reg] = Math.max(1.5, Math.min(need, (split.perSession[reg] ?? 0) * 1.25))
    }
    const pool = sessionPool(all, p, regions, r.next)
    const P = new SessionProblem({ pool, targets, budgetSec: budget, goal: p.goal, level: p.level, usedBefore: used })
    let best: SearchResult | null = null
    for (const alg of portfolio) {
      const res =
        alg === 'greedy' ? greedy(P, { rng: r })
          : alg === 'astar' ? astar(P, { rng: r, budget: 1500 })
            : alg === 'hill' ? hillClimbing(P, { rng: r, budget: 15000 })
              : simulatedAnnealing(P, { rng: r, budget: 9000 })
      if (!best || res.ev.score > best.ev.score + 1e-6) best = res
    }
    const result = best!
    const main = result.items
      .map((it) => planned(pool[it.ex], it.sets, p))
      .sort((a, b) => orderRank(a.exercise) - orderRank(b.exercise) || (PATTERN_ORDER[a.exercise.pattern] ?? 9) - (PATTERN_ORDER[b.exercise.pattern] ?? 9) || b.sets - a.sets)
    const firstBarbell = main.find((m) => m.exercise.equipment === 'barbell' && isMain(m.exercise))
    if (firstBarbell) firstBarbell.note = 'Work up with 2 lighter ramp-up sets first.'
    main.forEach((m) => used.add(m.exercise.id))
    for (const m of main) {
      for (const reg of m.exercise.regions) done.set(reg, (done.get(reg) ?? 0) + m.sets)
      for (const reg of m.exercise.regions2) done.set(reg, (done.get(reg) ?? 0) + 0.5 * m.sets)
    }
    for (const reg of regions) sessionsLeft.set(reg, (sessionsLeft.get(reg) ?? 1) - 1)

    const warmup = pickWarmup(all, p, regions, r)
    const cooldown = pickCooldown(all, p, regions, r)
    let finisher: PlannedExercise | undefined
    const finSec = finisherSeconds(p.goal, p.minutes)
    if (finSec) {
      const f = pickFinisher(all, p, r)
      if (f) {
        const rounds = Math.round(finSec / 60)
        finisher = { exercise: f, sets: rounds, reps: '40 s on, 20 s easy', restSec: 20, seconds: finSec, note: `${rounds} rounds, steady and hard` }
      }
    }
    sessions.push(composeSession(day, regions, targets, warmup, main, finisher, cooldown, p, result))
  }

  if (p.avoid.length) notes.push(`Exercises that load your ${listJoin(p.avoid.map(jointLabel))} were left out.`)
  const weekly = weeklyVolume(sessions, p, split.targets)
  const missing = weekly.filter((w) => MAJOR.includes(w.region) && w.target > 0 && w.achieved < 0.5 * w.target).map((w) => w.region)
  if (missing.length) {
    const labels = missing.map((m) => REGION_INFO[m].label.toLowerCase())
    const verb = labels.length === 1 && !labels[0].endsWith('s') ? 'gets' : 'get'
    const fix = p.avoid.length
      ? `That is mostly because exercises that load your ${listJoin(p.avoid.map(jointLabel))} were left out.`
      : !p.gear.includes('pullupbar') && missing.some((m) => m === 'back' || m === 'biceps')
        ? 'A pull-up bar or resistance bands would fix most of that.'
        : 'Resistance bands or a pair of dumbbells would fix most of that.'
    notes.push(`With this setup, ${listJoin(labels)} ${verb} less work than recommended. ${fix}`)
  }

  return { profile: p, sessions, weekly, notes, split, weeks: WEEKS }
}

export function composeSession(
  day: number, regions: Region[], targets: Partial<Record<Region, number>>, warmup: Exercise[], main: PlannedExercise[],
  finisher: PlannedExercise | undefined, cooldown: Exercise[], p: Profile, result: { ev: { score: number }; stats: Session['stats'] },
): Session {
  const wu = warmupSeconds(p.minutes), cd = cooldownSeconds(p.minutes)
  const mainSec = main.reduce((a, m) => a + m.seconds, 0)
  const seconds = wu + mainSec + (finisher?.seconds ?? 0) + cd
  const energy =
    kcal(3.5, p.bodyweightKg, wu) + kcal(2.3, p.bodyweightKg, cd) +
    main.reduce((a, m) => a + kcal(m.exercise.met, p.bodyweightKg, m.seconds), 0) +
    (finisher ? kcal(finisher.exercise.met * 0.8, p.bodyweightKg, finisher.seconds) : 0)
  return {
    day, regions, targets, warmup, main, finisher, cooldown,
    minutes: Math.round(seconds / 60),
    kcal: Math.round(energy / 5) * 5,
    score: Math.round(result.ev.score * 10) / 10,
    solvedBy: result.stats.algorithm,
    stats: result.stats,
  }
}

export function weeklyVolume(sessions: Session[], p: Profile, targets: Partial<Record<Region, number>>) {
  const acc = new Map<Region, number>()
  for (const s of sessions) {
    for (const m of [...s.main]) {
      for (const reg of m.exercise.regions) acc.set(reg, (acc.get(reg) ?? 0) + m.sets)
      for (const reg of m.exercise.regions2) acc.set(reg, (acc.get(reg) ?? 0) + 0.5 * m.sets)
    }
  }
  return [...MAJOR, ...MINOR]
    .filter((reg) => MAJOR.includes(reg) || (acc.get(reg) ?? 0) > 0)
    .map((reg) => {
      const [low, high] = MAJOR.includes(reg) ? targetBand(p.goal, p.level, reg) : [0, 0]
      return { region: reg, achieved: Math.round((acc.get(reg) ?? 0) * 10) / 10, target: Math.round((targets[reg] ?? 0) * 10) / 10, low, high }
    })
}

/** Same pattern + same primary region, usable by this person, ranked by how standard they are. */
export function alternatives(all: Exercise[], p: Profile, e: Exercise, exclude: Set<string>): Exercise[] {
  return all
    .filter((x) => x.id !== e.id && !exclude.has(x.id) && usable(x, p) && x.pattern === e.pattern && x.regions[0] === e.regions[0])
    .sort((a, b) => b.staple - a.staple)
    .slice(0, 6)
}

/** Replace one exercise in a session and recompute that session's numbers. */
export function swapExercise(program: Program, dayIdx: number, itemIdx: number, next: Exercise): Program {
  const p = program.profile
  const sessions = program.sessions.map((s, i) => {
    if (i !== dayIdx) return s
    const main = s.main.map((m, k) => (k === itemIdx ? { ...planned(next, m.sets, p), note: m.note } : m))
    return composeSession(s.day, s.regions, s.targets, s.warmup, main, s.finisher, s.cooldown, p, { ev: { score: s.score }, stats: s.stats })
  })
  return { ...program, sessions, weekly: weeklyVolume(sessions, p, program.split.targets) }
}

export function listJoin(xs: string[]): string {
  if (xs.length <= 1) return xs.join('')
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`
}

export function jointLabel(j: string): string {
  return ({ knees: 'knees', lowerback: 'lower back', shoulders: 'shoulders', wrists: 'wrists' } as Record<string, string>)[j] ?? j
}
