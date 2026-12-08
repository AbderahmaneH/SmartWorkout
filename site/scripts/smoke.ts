import { readFileSync } from 'node:fs'
import { planProgram, DEFAULT_PROFILE } from '../src/engine/program'
import type { Exercise, Profile } from '../src/engine/types'
const all: Exercise[] = JSON.parse(readFileSync(new URL('../public/data/exercises.json', import.meta.url), 'utf8'))
const D = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
function show(p: Profile) {
  const t = performance.now()
  const prog = planProgram(all, p)
  console.log(`\n### ${p.goal} ${p.level} days=${p.days.map(d=>D[d])} ${p.minutes}min gear=${p.gear.length} — ${Math.round(performance.now()-t)}ms  split nodes ${prog.split.nodes} bt ${prog.split.backtracks} cost ${prog.split.cost}`)
  prog.notes.forEach(n => console.log('  note:', n))
  for (const s of prog.sessions) {
    console.log(`  ${D[s.day]} [${s.regions.join(',')}] ${s.minutes}min ${s.kcal}kcal score ${s.score} by ${s.solvedBy} (${s.stats.ms}ms, bound ${s.stats.bound})`)
    console.log('    warmup:', s.warmup.map(e=>e.name).join(' / '))
    for (const m of s.main) console.log(`    ${m.sets}x${m.reps}  ${m.exercise.name}  [${m.exercise.pattern}] rest ${m.restSec}`)
    if (s.finisher) console.log('    finisher:', s.finisher.exercise.name)
    console.log('    cooldown:', s.cooldown.map(e=>e.name).join(' / '))
  }
  console.log('  weekly:', prog.weekly.map(w => `${w.region} ${w.achieved}/${w.target} [${w.low}-${w.high}]`).join(' | '))
}
show(DEFAULT_PROFILE)
show({ ...DEFAULT_PROFILE, days: [0,1,3,4], goal: 'strength', minutes: 75 })
show({ ...DEFAULT_PROFILE, days: [0,1,2,3,4,5], level: 'expert', minutes: 70 })
show({ ...DEFAULT_PROFILE, gear: [], level: 'beginner', goal: 'endurance', minutes: 40, days: [1,3,5] })
show({ ...DEFAULT_PROFILE, gear: ['dumbbells','bench','pullupbar'], days: [5,6], minutes: 45, avoid: ['knees'] })
