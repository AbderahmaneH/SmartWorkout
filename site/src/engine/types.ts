// Core types shared by the planner, the search algorithms and the UI.

export type Level = 'beginner' | 'intermediate' | 'expert'
export type Goal = 'strength' | 'hypertrophy' | 'endurance'

/** Planning regions. Upstream muscles are mapped onto these in data/build_dataset.py */
export type Region =
  | 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps'
  | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'abs'
  | 'traps' | 'lowerback' | 'forearms' | 'adductors' | 'abductors' | 'neck'

export type Pattern =
  | 'squat' | 'hinge' | 'hpush' | 'vpush' | 'hpull' | 'vpull' | 'chestiso' | 'delt' | 'curl' | 'triceps'
  | 'kneeflex' | 'kneeext' | 'calf' | 'hipab' | 'shrug' | 'grip' | 'neck' | 'flexion' | 'antiext' | 'rotation'
  | 'carry' | 'power' | 'jump' | 'throw' | 'cardio' | 'mobility' | 'stretch' | 'smr'

export type Role = 'main' | 'accessory' | 'power' | 'conditioning' | 'strongman' | 'warmup' | 'cooldown'

export type Joint = 'knees' | 'lowerback' | 'shoulders' | 'wrists'

export interface Exercise {
  id: string
  name: string
  level: Level
  category: string
  mechanic: 'compound' | 'isolation'
  force: string
  equipment: string
  /** gear ids required; "a|b" means either a or b is enough */
  gear: string[]
  primary: string[]
  secondary: string[]
  regions: Region[]
  regions2: Region[]
  pattern: Pattern
  role: Role
  staple: number
  joints: Joint[]
  unilateral: boolean
  static: boolean
  tempo: number
  met: number
  img: boolean
  steps: string[]
}

export type Emphasis = 0 | 0.5 | 1 | 1.4

export interface Profile {
  level: Level
  goal: Goal
  /** weekday indices, 0 = Monday */
  days: number[]
  minutes: number
  gear: string[]
  emphasis: Partial<Record<Region, Emphasis>>
  avoid: Joint[]
  bodyweightKg: number
  seed: number
}

export interface Item {
  ex: number // index into the session's candidate pool
  sets: number
}

export interface PlannedExercise {
  exercise: Exercise
  sets: number
  reps: string
  restSec: number
  seconds: number
  note?: string
}

export interface Session {
  day: number
  regions: Region[]
  targets: Partial<Record<Region, number>>
  warmup: Exercise[]
  main: PlannedExercise[]
  finisher?: PlannedExercise
  cooldown: Exercise[]
  minutes: number
  kcal: number
  score: number
  solvedBy: string
  stats: SearchStats
}

export interface SearchStats {
  algorithm: string
  score: number
  bound?: number
  nodes: number
  ms: number
  trace: [number, number][] // [evaluations, best score]
}

export interface Program {
  profile: Profile
  sessions: Session[]
  weekly: { region: Region; achieved: number; target: number; low: number; high: number }[]
  notes: string[]
  split: SplitResult
  weeks: WeekBlock[]
}

export interface WeekBlock {
  week: number
  label: string
  rir: string
  setFactor: number
  extraSetOnFirst: boolean
}

export interface SplitEvent {
  t: 'assign' | 'unassign' | 'solution'
  region?: Region
  day?: number
  cost?: number
}

export interface SplitResult {
  assignment: Record<number, Region[]> // day -> regions
  perSession: Partial<Record<Region, number>> // effective sets per session
  frequency: Partial<Record<Region, number>>
  cost: number
  nodes: number
  backtracks: number
  ms: number
  trace: SplitEvent[]
  relaxations: string[]
  volumeScale: number
  targets: Partial<Record<Region, number>>
}
