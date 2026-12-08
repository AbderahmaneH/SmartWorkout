import { useEffect, useState, useSyncExternalStore } from 'react'
import type { LabRun } from '../engine/lab'
import { DEFAULT_PROFILE } from '../engine/program'
import type { Exercise, Profile, Program, Region } from '../engine/types'

export const BASE = import.meta.env.BASE_URL
export const DATA_URL = new URL(`${BASE}data/exercises.json`, location.href).href
export const imgUrl = (id: string, frame: 0 | 1) => `${BASE}img/${encodeURIComponent(id)}/${frame}.webp`

// ---------------------------------------------------------------- data
let dataPromise: Promise<Exercise[]> | null = null
export function loadExercises(): Promise<Exercise[]> {
  dataPromise ??= fetch(DATA_URL).then((r) => r.json())
  return dataPromise
}
export function useExercises(): Exercise[] | null {
  const [data, setData] = useState<Exercise[] | null>(null)
  useEffect(() => { loadExercises().then(setData) }, [])
  return data
}

// ---------------------------------------------------------------- worker
let worker: Worker | null = null
let nextId = 1
const handlers = new Map<number, (m: any) => void>()
function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./planner.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (ev) => handlers.get(ev.data.id)?.(ev.data)
  }
  return worker
}

export function requestPlan(profile: Profile): Promise<{ program: Program; ms: number }> {
  const id = nextId++
  return new Promise((resolve, reject) => {
    handlers.set(id, (m) => {
      handlers.delete(id)
      if (m.type === 'error') reject(new Error(m.message))
      else resolve({ program: m.program, ms: m.ms })
    })
    getWorker().postMessage({ id, type: 'plan', profile, dataUrl: DATA_URL })
  })
}

export function requestLab(profile: Profile, day: number, onRun: (r: LabRun) => void): Promise<{ regions: Region[]; poolSize: number; budgetMin: number; targets: Partial<Record<Region, number>> }> {
  const id = nextId++
  return new Promise((resolve, reject) => {
    handlers.set(id, (m) => {
      if (m.type === 'lab-run') onRun(m.run)
      else if (m.type === 'error') { handlers.delete(id); reject(new Error(m.message)) }
      else if (m.type === 'lab-done') { handlers.delete(id); resolve(m.meta) }
    })
    getWorker().postMessage({ id, type: 'lab', profile, day, dataUrl: DATA_URL })
  })
}

// ---------------------------------------------------------------- profile store (shared across pages)
const KEY = 'setlist.profile.v2'
function initialProfile(): Profile {
  const fromUrl = decodeProfile(new URLSearchParams(location.hash.split('?')[1] ?? '').get('p'))
  if (fromUrl) return fromUrl
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...DEFAULT_PROFILE, ...JSON.parse(raw) }
  } catch { /* ignore */ }
  return DEFAULT_PROFILE
}
let profile: Profile = initialProfile()
const listeners = new Set<() => void>()
export function setProfile(next: Profile | ((p: Profile) => Profile)) {
  profile = typeof next === 'function' ? next(profile) : next
  try { localStorage.setItem(KEY, JSON.stringify(profile)) } catch { /* ignore */ }
  listeners.forEach((l) => l())
}
export function useProfile(): Profile {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => profile)
}

export function encodeProfile(p: Profile): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(p)))).replace(/=+$/, '')
}
export function decodeProfile(s: string | null): Profile | null {
  if (!s) return null
  try { return { ...DEFAULT_PROFILE, ...JSON.parse(decodeURIComponent(escape(atob(s)))) } } catch { return null }
}

// ---------------------------------------------------------------- router
function readHash() {
  const h = location.hash.replace(/^#/, '') || '/'
  const [path, query] = h.split('?')
  return { path: path || '/', query: new URLSearchParams(query ?? '') }
}
let route = readHash()
const routeListeners = new Set<() => void>()
window.addEventListener('hashchange', () => {
  const prev = route.path
  route = readHash()
  routeListeners.forEach((l) => l())
  if (prev !== route.path) window.scrollTo({ top: 0 })
})
export function useRoute() {
  return useSyncExternalStore((l) => { routeListeners.add(l); return () => routeListeners.delete(l) }, () => route)
}
export function href(path: string) { return `#${path}` }
