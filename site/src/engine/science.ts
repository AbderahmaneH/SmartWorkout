// Training parameters. The numbers follow mainstream evidence-based guidance and are kept
// deliberately simple so they can be read and argued with:
//  - weekly volume per muscle: ~10-20 hard sets for hypertrophy (Schoenfeld, Ogborn & Krieger 2017;
//    Baz-Valle et al. 2022), less for strength-focused and novice lifters
//  - each muscle trained at least twice a week when the schedule allows (Schoenfeld et al. 2016)
//  - ~48 h between hard sessions for the same large muscle group
//  - rep ranges / rest intervals per goal follow ACSM's progression models (2009)
//  - energy uses MET values from the 2011 Compendium of Physical Activities
import type { Exercise, Goal, Level, Region } from './types'

export const MAJOR: Region[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs']
export const MINOR: Region[] = ['traps', 'lowerback', 'forearms', 'adductors', 'abductors', 'neck']

export type Group = 'push' | 'pull' | 'legs' | 'core'

export const REGION_INFO: Record<Region, { label: string; group: Group; gap: number; directShare: number }> = {
  chest: { label: 'Chest', group: 'push', gap: 2, directShare: 1 },
  shoulders: { label: 'Shoulders', group: 'push', gap: 2, directShare: 0.7 },
  triceps: { label: 'Triceps', group: 'push', gap: 2, directShare: 0.6 },
  back: { label: 'Back', group: 'pull', gap: 2, directShare: 1 },
  biceps: { label: 'Biceps', group: 'pull', gap: 2, directShare: 0.6 },
  quads: { label: 'Quads', group: 'legs', gap: 2, directShare: 1 },
  hamstrings: { label: 'Hamstrings', group: 'legs', gap: 2, directShare: 0.8 },
  glutes: { label: 'Glutes', group: 'legs', gap: 2, directShare: 0.5 },
  calves: { label: 'Calves', group: 'legs', gap: 1, directShare: 1 },
  abs: { label: 'Abs', group: 'core', gap: 1, directShare: 0.8 },
  traps: { label: 'Traps', group: 'pull', gap: 1, directShare: 0 },
  lowerback: { label: 'Lower back', group: 'core', gap: 1, directShare: 0 },
  forearms: { label: 'Forearms', group: 'pull', gap: 1, directShare: 0 },
  adductors: { label: 'Adductors', group: 'legs', gap: 1, directShare: 0 },
  abductors: { label: 'Abductors', group: 'legs', gap: 1, directShare: 0 },
  neck: { label: 'Neck', group: 'core', gap: 1, directShare: 0 },
}

export const GOAL_INFO: Record<Goal, {
  label: string
  repsMain: [number, number]
  repsAcc: [number, number]
  restMain: number
  restAcc: number
  sets: number[]
  holdSec: number
}> = {
  strength: { label: 'Get stronger', repsMain: [4, 6], repsAcc: [6, 10], restMain: 180, restAcc: 105, sets: [3, 4, 5], holdSec: 30 },
  hypertrophy: { label: 'Build muscle', repsMain: [6, 10], repsAcc: [10, 15], restMain: 120, restAcc: 75, sets: [2, 3, 4], holdSec: 40 },
  endurance: { label: 'Fitness & endurance', repsMain: [12, 15], repsAcc: [15, 20], restMain: 60, restAcc: 45, sets: [2, 3], holdSec: 45 },
}

/** Weekly effective sets per region for an intermediate lifter. */
const BASE_VOLUME: Record<Goal, Partial<Record<Region, number>>> = {
  strength: { chest: 9, back: 10, shoulders: 7, biceps: 5, triceps: 6, quads: 9, hamstrings: 7, glutes: 6, calves: 5, abs: 6 },
  hypertrophy: { chest: 12, back: 14, shoulders: 11, biceps: 9, triceps: 9, quads: 12, hamstrings: 10, glutes: 9, calves: 8, abs: 8 },
  endurance: { chest: 8, back: 9, shoulders: 7, biceps: 5, triceps: 5, quads: 9, hamstrings: 7, glutes: 7, calves: 6, abs: 9 },
}

export const LEVEL_VOLUME: Record<Level, number> = { beginner: 0.7, intermediate: 1, expert: 1.25 }
export const LEVEL_RANK: Record<Level, number> = { beginner: 0, intermediate: 1, expert: 2 }

export function weeklyTarget(goal: Goal, level: Level, region: Region, emphasis = 1): number {
  const base = BASE_VOLUME[goal][region] ?? 0
  return base * LEVEL_VOLUME[level] * emphasis
}

/** Recommended band shown next to each region's achieved volume. */
export function targetBand(goal: Goal, level: Level, region: Region): [number, number] {
  const t = weeklyTarget(goal, level, region)
  return [Math.round(t * 0.75), Math.round(t * 1.3)]
}

/** Max effective sets for one region in one session before returns flatten out. */
export const PER_SESSION_CAP = 10

// --------------------------------------------------------------------------- //
// Time model
// --------------------------------------------------------------------------- //
export function isMain(e: Exercise): boolean {
  return e.role === 'main' || e.role === 'power' || e.role === 'strongman'
}

export function repsFor(e: Exercise, goal: Goal): [number, number] {
  const g = GOAL_INFO[goal]
  if (e.role === 'power') return goal === 'endurance' ? [8, 10] : [3, 5]
  if (e.pattern === 'calf' || e.pattern === 'flexion' || e.pattern === 'rotation') return [Math.max(g.repsAcc[0], 10), Math.max(g.repsAcc[1], 15)]
  return isMain(e) ? g.repsMain : g.repsAcc
}

export function restFor(e: Exercise, goal: Goal): number {
  const g = GOAL_INFO[goal]
  if (e.role === 'power') return Math.max(g.restMain, 120)
  if (e.pattern === 'flexion' || e.pattern === 'antiext' || e.pattern === 'rotation' || e.pattern === 'calf') return Math.min(g.restAcc, 60)
  return isMain(e) ? g.restMain : g.restAcc
}

function setupSec(e: Exercise): number {
  if (e.equipment === 'barbell' && isMain(e)) return 120 // loading plates + a ramp-up set
  if (e.equipment === 'barbell' || e.equipment === 'machine' || e.equipment === 'cable') return 50
  return 30
}

/** Seconds of work in one set (both sides for unilateral moves). */
export function workSec(e: Exercise, goal: Goal): number {
  if (e.static) return GOAL_INFO[goal].holdSec * (e.unilateral ? 2 : 1)
  const [lo, hi] = repsFor(e, goal)
  const reps = (lo + hi) / 2
  return reps * e.tempo * (e.unilateral ? 2 : 1) + (e.unilateral ? 8 : 0)
}

/** Seconds of work + rest per set, excluding setup (used by optimistic bounds). */
export function secPerSet(e: Exercise, goal: Goal): number {
  return workSec(e, goal) + restFor(e, goal)
}

export function exerciseSeconds(e: Exercise, sets: number, goal: Goal): number {
  return setupSec(e) + sets * secPerSet(e, goal)
}

export function warmupSeconds(minutes: number): number {
  return minutes >= 45 ? 7 * 60 : 5 * 60
}
export function cooldownSeconds(minutes: number): number {
  return minutes >= 40 ? 3 * 60 : 2 * 60
}
export function finisherSeconds(goal: Goal, minutes: number): number {
  if (goal !== 'endurance') return 0
  return minutes >= 50 ? 10 * 60 : 6 * 60
}

/** Time left for the searched part of a session. */
export function sessionBudget(goal: Goal, minutes: number): number {
  return minutes * 60 - warmupSeconds(minutes) - cooldownSeconds(minutes) - finisherSeconds(goal, minutes)
}

/** kcal = MET x kg x hours (Compendium convention). */
export function kcal(met: number, kg: number, seconds: number): number {
  return met * kg * (seconds / 3600)
}

export function repsLabel(e: Exercise, goal: Goal): string {
  if (e.static) return `${GOAL_INFO[goal].holdSec}s hold${e.unilateral ? ' each side' : ''}`
  const [lo, hi] = repsFor(e, goal)
  return `${lo}–${hi}${e.unilateral ? ' each side' : ''}`
}
