/// <reference lib="webworker" />
import { planProgram } from '../engine/program'
import { runLab } from '../engine/lab'
import type { Exercise, Profile } from '../engine/types'

let exercises: Exercise[] | null = null

type Msg =
  | { id: number; type: 'plan'; profile: Profile; dataUrl: string }
  | { id: number; type: 'lab'; profile: Profile; day: number; dataUrl: string }

self.onmessage = async (ev: MessageEvent<Msg>) => {
  const msg = ev.data
  try {
    if (!exercises) exercises = (await (await fetch(msg.dataUrl)).json()) as Exercise[]
    if (msg.type === 'plan') {
      const t = performance.now()
      const program = planProgram(exercises, msg.profile)
      postMessage({ id: msg.id, type: 'plan', program, ms: Math.round(performance.now() - t) })
    } else {
      const meta = runLab(exercises, msg.profile, msg.day, (run) => postMessage({ id: msg.id, type: 'lab-run', run }))
      postMessage({ id: msg.id, type: 'lab-done', meta })
    }
  } catch (err) {
    postMessage({ id: msg.id, type: 'error', message: String(err) })
  }
}
