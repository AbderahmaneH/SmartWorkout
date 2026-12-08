// A faithful port of the 2nd-year version (legacy/v1/streamlit_app/sonia.py): its derived
// fields (duration_seconds, intensity, cost), its filter and its DFS planner. Used only to
// compare v1 plans with v2 plans under the same, realistic evaluation.
import type { Exercise, Level, Region } from './types'

const GROUPS: Record<string, string[]> = {
  Chest: ['chest'], Back: ['lats', 'middle back', 'traps', 'lower back'], Shoulders: ['shoulders', 'neck'],
  Arms: ['biceps', 'triceps', 'forearms'], Core: ['abdominals'],
  Legs: ['quadriceps', 'hamstrings', 'calves', 'adductors', 'abductors', 'glutes'],
}
const REGION_TO_GROUP: Partial<Record<Region, string>> = {
  chest: 'Chest', back: 'Back', shoulders: 'Shoulders', biceps: 'Arms', triceps: 'Arms', quads: 'Legs',
  hamstrings: 'Legs', glutes: 'Legs', calves: 'Legs', abs: 'Core',
}
const GEAR_TO_V1: Record<string, string> = {
  barbell: 'barbell', dumbbells: 'dumbbell', cable: 'cable', machines: 'machine', kettlebells: 'kettlebells', bands: 'bands',
  medball: 'medicine ball', swissball: 'exercise ball', foamroller: 'foam roll', ezbar: 'e-z curl bar', specialty: 'other',
}

export function v1Fields(e: Exercise) {
  const perRep = e.category === 'stretching' ? 6 : e.mechanic === 'isolation' ? 4 : e.mechanic === 'compound' ? 8 : 6
  const duration = (12 * perRep + 90) * 3
  let intensity = 3
  if (e.level === 'beginner') intensity = e.equipment === 'body only' ? 2 : 3
  else if (e.level === 'intermediate') intensity = e.mechanic === 'compound' ? 4 : 3
  else intensity = 5
  let cost = 10 + intensity * 5 + (e.primary.length + e.secondary.length) * 2
  cost += e.equipment === 'body only' ? 0 : e.equipment === 'machine' ? 3 : 5
  cost += e.level === 'intermediate' ? 2 : e.level === 'expert' ? 5 : 0
  return { duration, intensity, cost: Math.max(10, Math.min(50, cost)) }
}

export function v1Plan(all: Exercise[], gear: string[], level: Level, regions: Region[], targetSeconds: number): Exercise[] {
  const groups = [...new Set(regions.map((r) => REGION_TO_GROUP[r]).filter(Boolean) as string[])]
  const muscles = new Set(groups.flatMap((g) => GROUPS[g]))
  const equip = new Set(gear.map((g) => GEAR_TO_V1[g]).filter(Boolean))
  equip.add('body only')
  const [minI, maxI] = level === 'beginner' ? [2, 3] : level === 'intermediate' ? [3, 4] : [4, 5]
  const levels = level === 'beginner' ? ['beginner'] : level === 'intermediate' ? ['beginner', 'intermediate'] : ['beginner', 'intermediate', 'expert']
  const pri: Record<string, number> = { expert: 0, intermediate: 1, beginner: 2 }

  const pool = all
    .filter((e) => equip.has(e.equipment) && levels.includes(e.level) && e.primary.some((m) => muscles.has(m)))
    .map((e) => ({ e, ...v1Fields(e) }))
    .filter((x) => x.intensity >= minI && x.intensity <= maxI)
    .sort((a, b) => pri[a.e.level] - pri[b.e.level] || a.cost - b.cost)
  if (!pool.length) return []
  const mult = level === 'beginner' ? 35 : level === 'intermediate' ? 45 : 50
  const maxCost = (targetSeconds / 530) * mult

  const isGoal = (d: number, c: number) => {
    const dr = d / targetSeconds, cr = c / maxCost
    return dr >= 0.85 && dr <= 1.15 && cr >= 0.85 && cr <= 1.15 && dr + cr >= 1.9 && dr + cr <= 2.1
  }
  const top = pool.slice(0, 50)
  const stack: [number[], number, number][] = top.map((x, i) => [[i], x.duration, x.cost])
  let best: number[] | null = null, bestDiff = Infinity, nodes = 0
  while (stack.length && nodes < 200000) {
    const [path, d, c] = stack.pop()!
    nodes++
    if (d / targetSeconds > 1.2 || c / maxCost > 1.2) continue
    if (isGoal(d, c)) return path.map((i) => top[i].e)
    const diff = Math.abs(d / targetSeconds + c / maxCost - 1.8)
    if (diff < bestDiff) { bestDiff = diff; best = path }
    for (let i = 0; i < top.length; i++) {
      if (path.includes(i)) continue
      const nd = d + top[i].duration, nc = c + top[i].cost
      if (nd / targetSeconds <= 1.2 && nc / maxCost <= 1.2) stack.push([[...path, i], nd, nc])
    }
  }
  return (best ?? []).map((i) => top[i].e)
}
