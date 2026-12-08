import { useEffect, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { imgUrl } from '../lib/client'
import type { Exercise } from '../engine/types'

/**
 * Each exercise in the dataset has two photos: start and end position.
 * Alternating them turns the pair into a two-frame stop-motion loop.
 */
export function Flipbook({ ex, play = false, size = 'md', interval = 650 }: {
  ex: Pick<Exercise, 'id' | 'name' | 'img'>
  play?: boolean
  size?: 'sm' | 'md' | 'lg'
  interval?: number
}) {
  const reduce = useReducedMotion()
  const [frame, setFrame] = useState<0 | 1>(0)
  useEffect(() => {
    if (!play || reduce || !ex.img) { setFrame(0); return }
    const t = setInterval(() => setFrame((f) => (f ? 0 : 1)), interval)
    return () => clearInterval(t)
  }, [play, reduce, ex.img, interval])

  if (!ex.img) {
    return (
      <span className={`flip flip-${size} flip-empty`} role="img" aria-label={`${ex.name} (no photo)`}>
        <span>{initials(ex.name)}</span>
      </span>
    )
  }
  return (
    <span className={`flip flip-${size}`} role="img" aria-label={`${ex.name}, start and end position`}>
      <img src={imgUrl(ex.id, 0)} alt="" loading="lazy" decoding="async" />
      <img src={imgUrl(ex.id, 1)} alt="" loading="lazy" decoding="async" style={{ opacity: frame }} />
    </span>
  )
}

function initials(name: string) {
  return name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join('')
}
