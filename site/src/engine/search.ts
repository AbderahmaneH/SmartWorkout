// Search algorithms for the session-composition problem.
// Uninformed tree search (DFS, DLS), informed tree search (Greedy, A*),
// and local / population-based search (Hill climbing, Simulated annealing, Genetic).
import { canonical, MAX_EXERCISES, type Evaluation, type SessionProblem } from './session'
import type { Rng } from './rng'
import type { Item, SearchStats } from './types'

export interface SearchResult {
  items: Item[]
  ev: Evaluation
  stats: SearchStats
}

export interface SearchOptions {
  rng: Rng
  /** budget in evaluations (local search) or expansions (tree search) */
  budget?: number
}

export type AlgorithmId = 'dfs' | 'dls' | 'greedy' | 'astar' | 'hill' | 'anneal' | 'genetic'

export const ALGORITHMS: Record<AlgorithmId, { name: string; family: string; blurb: string }> = {
  dfs: { name: 'Depth-first search', family: 'Uninformed', blurb: 'Explores one branch to the bottom before backing up. No sense of direction.' },
  dls: { name: 'Depth-limited search', family: 'Uninformed', blurb: 'DFS with a cap on how many exercises a branch may hold.' },
  greedy: { name: 'Greedy', family: 'Informed', blurb: 'Adds whatever improves the score most per minute, never looks back.' },
  astar: { name: 'A*', family: 'Informed', blurb: 'Best-first on g + h with an admissible bound, so it can prove optimality.' },
  hill: { name: 'Hill climbing', family: 'Local search', blurb: 'Steepest ascent over add / remove / swap moves, with random restarts.' },
  anneal: { name: 'Simulated annealing', family: 'Local search', blurb: 'Accepts worse moves early on, cools down into a good optimum.' },
  genetic: { name: 'Genetic algorithm', family: 'Population', blurb: 'Breeds a population of sessions with crossover and mutation.' },
}

class Tracker {
  best: Item[] = []
  bestEv: Evaluation
  trace: [number, number][] = []
  private t0 = performance.now()
  private P: SessionProblem
  constructor(P: SessionProblem) {
    this.P = P
    this.bestEv = P.evaluate([])
    this.trace.push([P.evaluations, this.bestEv.score])
  }
  offer(items: Item[], ev: Evaluation) {
    if (ev.score > this.bestEv.score + 1e-9 && ev.seconds <= this.P.budget) {
      this.best = items.map((x) => ({ ...x }))
      this.bestEv = ev
      this.trace.push([this.P.evaluations, ev.score])
    }
  }
  done(algorithm: string, nodes: number, bound?: number): SearchResult {
    this.trace.push([this.P.evaluations, this.bestEv.score])
    return {
      items: canonical(this.best),
      ev: this.bestEv,
      stats: {
        algorithm,
        score: round(this.bestEv.score),
        bound: bound === undefined ? undefined : round(Math.max(bound, this.bestEv.score)),
        nodes,
        ms: round(performance.now() - this.t0),
        trace: thin(this.trace, 160),
      },
    }
  }
}

// --------------------------------------------------------------------------- //
// Uninformed tree search
// --------------------------------------------------------------------------- //
function depthFirst(P: SessionProblem, opts: SearchOptions, depthLimit: number, name: string): SearchResult {
  const budget = opts.budget ?? 20000
  const tr = new Tracker(P)
  // stack of (items, last index, seconds)
  const stack: [Item[], number, number][] = [[[], -1, 0]]
  let nodes = 0
  while (stack.length && nodes < budget) {
    const [items, last, secs] = stack.pop()!
    nodes++
    if (items.length) tr.offer(items, P.evaluate(items))
    if (items.length >= depthLimit) continue
    const kids = P.children(items, last, secs)
    // push in reverse so the lowest index (first in data order) is explored first
    for (let k = kids.length - 1; k >= 0; k--) {
      const { item, idx } = kids[k]
      stack.push([[...items, item], idx, secs + P.setup[item.ex] + item.sets * P.sps[item.ex]])
    }
  }
  return tr.done(name, nodes)
}

export function dfs(P: SessionProblem, opts: SearchOptions) {
  return depthFirst(P, opts, MAX_EXERCISES, 'dfs')
}

export function dls(P: SessionProblem, opts: SearchOptions) {
  // limit = how many exercises a typical session of this length holds
  const avg = P.setup.reduce((a, b) => a + b, 0) / P.n + 3 * (P.sps.reduce((a, b) => a + b, 0) / P.n)
  const limit = Math.max(3, Math.min(MAX_EXERCISES, Math.round(P.budget / avg)))
  return depthFirst(P, opts, limit, 'dls')
}

// --------------------------------------------------------------------------- //
// Greedy: best marginal gain per minute, until nothing helps
// --------------------------------------------------------------------------- //
export function greedy(P: SessionProblem, opts: SearchOptions, randomised = false): SearchResult {
  const tr = new Tracker(P)
  let items: Item[] = []
  let cur = P.evaluate(items)
  let nodes = 0
  for (;;) {
    const used = new Set(items.map((x) => x.ex))
    let bestGain = 0, bestItems: Item[] | null = null, bestEv: Evaluation | null = null
    const cands: { items: Item[]; ev: Evaluation; gain: number }[] = []
    if (items.length >= MAX_EXERCISES) break
    for (let j = 0; j < P.n; j++) {
      if (used.has(j)) continue
      for (const s of P.setOptions) {
        const next = [...items, { ex: j, sets: s }]
        const secs = cur.seconds + P.setup[j] + s * P.sps[j]
        if (secs > P.budget) continue
        const ev = P.evaluate(next)
        nodes++
        const gain = (ev.score - cur.score) / ((secs - cur.seconds) / 60)
        if (randomised) cands.push({ items: next, ev, gain })
        if (gain > bestGain) { bestGain = gain; bestItems = next; bestEv = ev }
      }
    }
    if (randomised && cands.length) {
      const good = cands.filter((c) => c.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, 4)
      if (!good.length) break
      const c = good[opts.rng.int(good.length)]
      items = c.items; cur = c.ev
    } else {
      if (!bestItems || !bestEv) break
      items = bestItems; cur = bestEv
    }
    tr.offer(items, cur)
  }
  return tr.done('greedy', nodes)
}

// --------------------------------------------------------------------------- //
// A*: best-first on f = g + h where f is an admissible upper bound.
// A "stop here" terminal node is pushed with f = g; popping a terminal first proves optimality.
// --------------------------------------------------------------------------- //
interface ANode { items: Item[]; last: number; secs: number; f: number; terminal: boolean; ev: Evaluation }

export function astar(P: SessionProblem, opts: SearchOptions): SearchResult {
  const budget = opts.budget ?? 6000
  const tr = new Tracker(P)
  // seed the incumbent with a greedy solution: prunes branches that cannot beat it
  const seed = greedy(P, opts)
  tr.offer(seed.items, seed.ev)
  const heap = new MaxHeap<ANode>((n) => n.f)
  const rootEv = P.evaluate([])
  heap.push({ items: [], last: -1, secs: 0, f: P.upperBound([], -1, rootEv), terminal: false, ev: rootEv })
  let expansions = 0
  let proven = false
  while (heap.size && expansions < budget) {
    const node = heap.pop()!
    if (node.f <= tr.bestEv.score + 1e-9) { proven = true; break } // nothing left can beat the incumbent
    if (node.terminal) { tr.offer(node.items, node.ev); proven = true; break }
    expansions++
    heap.push({ ...node, terminal: true, f: node.ev.score })
    for (const { item, idx } of P.children(node.items, node.last, node.secs)) {
      const items = [...node.items, item]
      const ev = P.evaluate(items)
      tr.offer(items, ev)
      const f = P.upperBound(items, idx, ev)
      if (f > tr.bestEv.score + 1e-9) heap.push({ items, last: idx, secs: ev.seconds, f, terminal: false, ev })
    }
  }
  const bound = proven ? tr.bestEv.score : heap.size ? heap.peek()!.f : tr.bestEv.score
  return tr.done('astar', expansions, bound)
}

// --------------------------------------------------------------------------- //
// Local search moves
// --------------------------------------------------------------------------- //
function randomSolution(P: SessionProblem, r: Rng): Item[] {
  const items: Item[] = []
  const used = new Set<number>()
  let secs = 0
  for (let tries = 0; tries < 60 && items.length < MAX_EXERCISES; tries++) {
    const j = r.int(P.n)
    if (used.has(j)) continue
    const s = r.pick(P.setOptions)
    const add = P.setup[j] + s * P.sps[j]
    if (secs + add > P.budget) continue
    items.push({ ex: j, sets: s }); used.add(j); secs += add
  }
  return items
}

function randomNeighbour(P: SessionProblem, items: Item[], r: Rng): Item[] | null {
  const k = items.length
  const move = r.int(4)
  const next = items.map((x) => ({ ...x }))
  if (move === 0 || k === 0) { // add
    if (k >= MAX_EXERCISES) return null
    const j = r.int(P.n)
    if (items.some((x) => x.ex === j)) return null
    next.push({ ex: j, sets: r.pick(P.setOptions) })
  } else if (move === 1) { // remove
    next.splice(r.int(k), 1)
  } else if (move === 2) { // swap for another exercise
    const j = r.int(P.n)
    if (items.some((x) => x.ex === j)) return null
    next[r.int(k)].ex = j
  } else { // change sets
    const i = r.int(k)
    const opts = P.setOptions
    const pos = opts.indexOf(next[i].sets) + (r.next() < 0.5 ? -1 : 1)
    if (pos < 0 || pos >= opts.length) return null
    next[i].sets = opts[pos]
  }
  return P.feasible(next) ? next : null
}

function allNeighbours(P: SessionProblem, items: Item[]): Item[][] {
  const out: Item[][] = []
  const used = new Set(items.map((x) => x.ex))
  const push = (n: Item[]) => { if (P.feasible(n)) out.push(n) }
  if (items.length < MAX_EXERCISES)
    for (let j = 0; j < P.n; j++) if (!used.has(j)) for (const s of P.setOptions) push([...items, { ex: j, sets: s }])
  items.forEach((_, i) => {
    push(items.filter((__, k) => k !== i))
    for (let j = 0; j < P.n; j++) if (!used.has(j)) push(items.map((x, k) => (k === i ? { ex: j, sets: x.sets } : x)))
    for (const s of P.setOptions) if (s !== items[i].sets) push(items.map((x, k) => (k === i ? { ex: x.ex, sets: s } : x)))
  })
  return out
}

export function hillClimbing(P: SessionProblem, opts: SearchOptions): SearchResult {
  const budget = opts.budget ?? 40000
  const tr = new Tracker(P)
  const start = P.evaluations
  let restarts = 0
  while (P.evaluations - start < budget) {
    restarts++
    let cur = randomSolution(P, opts.rng)
    let curEv = P.evaluate(cur)
    for (;;) {
      if (P.evaluations - start >= budget) break
      let best: Item[] | null = null, bestEv = curEv
      for (const n of allNeighbours(P, cur)) {
        const ev = P.evaluate(n)
        if (ev.score > bestEv.score + 1e-9) { best = n; bestEv = ev }
      }
      if (!best) break // local optimum
      cur = best; curEv = bestEv
      tr.offer(cur, curEv)
    }
    tr.offer(cur, curEv)
  }
  return tr.done('hill', restarts)
}

export function simulatedAnnealing(P: SessionProblem, opts: SearchOptions): SearchResult {
  const iters = opts.budget ?? 40000
  const tr = new Tracker(P)
  let cur = randomSolution(P, opts.rng)
  let curEv = P.evaluate(cur)
  tr.offer(cur, curEv)
  const T0 = 12, T1 = 0.05
  let accepted = 0
  for (let i = 0; i < iters; i++) {
    const T = T0 * Math.pow(T1 / T0, i / iters)
    const n = randomNeighbour(P, cur, opts.rng)
    if (!n) continue
    const ev = P.evaluate(n)
    const d = ev.score - curEv.score
    if (d >= 0 || opts.rng.next() < Math.exp(d / T)) {
      cur = n; curEv = ev; accepted++
      tr.offer(cur, curEv)
    }
  }
  return tr.done('anneal', accepted)
}

export function genetic(P: SessionProblem, opts: SearchOptions): SearchResult {
  const budget = opts.budget ?? 40000
  const r = opts.rng
  const tr = new Tracker(P)
  const start = P.evaluations
  const size = 40
  type Ind = { items: Item[]; ev: Evaluation }
  const mk = (items: Item[]): Ind => { const ev = P.evaluate(items); tr.offer(items, ev); return { items, ev } }
  let pop: Ind[] = Array.from({ length: size }, () => mk(randomSolution(P, r)))
  let generations = 0
  const tournament = () => {
    let best = pop[r.int(size)]
    for (let k = 0; k < 2; k++) { const c = pop[r.int(size)]; if (c.ev.score > best.ev.score) best = c }
    return best
  }
  while (P.evaluations - start < budget) {
    generations++
    pop.sort((a, b) => b.ev.score - a.ev.score)
    const next: Ind[] = pop.slice(0, 2) // elitism
    while (next.length < size) {
      const a = tournament(), b = tournament()
      // uniform crossover over the union of genes, then repair to fit the time budget
      const genes = new Map<number, number>()
      for (const g of [...a.items, ...b.items]) if (r.next() < 0.6) genes.set(g.ex, g.sets)
      let child: Item[] = [...genes].map(([ex, sets]) => ({ ex, sets }))
      while (child.length && !P.feasible(child)) child.splice(r.int(child.length), 1)
      for (let k = 0; k < 2; k++) if (r.next() < 0.5) { const m = randomNeighbour(P, child, r); if (m) child = m }
      next.push(mk(child))
    }
    pop = next
  }
  return tr.done('genetic', generations)
}

export function runAlgorithm(id: AlgorithmId, P: SessionProblem, opts: SearchOptions): SearchResult {
  switch (id) {
    case 'dfs': return dfs(P, opts)
    case 'dls': return dls(P, opts)
    case 'greedy': return greedy(P, opts)
    case 'astar': return astar(P, opts)
    case 'hill': return hillClimbing(P, opts)
    case 'anneal': return simulatedAnnealing(P, opts)
    case 'genetic': return genetic(P, opts)
  }
}

// --------------------------------------------------------------------------- //
class MaxHeap<T> {
  private a: T[] = []
  private key: (x: T) => number
  constructor(key: (x: T) => number) { this.key = key }
  get size() { return this.a.length }
  peek() { return this.a[0] }
  push(x: T) {
    const a = this.a; a.push(x)
    let i = a.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (this.key(a[p]) >= this.key(a[i])) break
      ;[a[p], a[i]] = [a[i], a[p]]; i = p
    }
  }
  pop(): T | undefined {
    const a = this.a
    if (!a.length) return undefined
    const top = a[0], last = a.pop()!
    if (a.length) {
      a[0] = last
      let i = 0
      for (;;) {
        const l = 2 * i + 1, r = l + 1
        let m = i
        if (l < a.length && this.key(a[l]) > this.key(a[m])) m = l
        if (r < a.length && this.key(a[r]) > this.key(a[m])) m = r
        if (m === i) break
        ;[a[m], a[i]] = [a[i], a[m]]; i = m
      }
    }
    return top
  }
}

function round(x: number) { return Math.round(x * 100) / 100 }
function thin<T>(arr: T[], max: number): T[] {
  if (arr.length <= max) return arr
  const out: T[] = []
  for (let i = 0; i < max; i++) out.push(arr[Math.floor((i * (arr.length - 1)) / (max - 1))])
  return out
}
