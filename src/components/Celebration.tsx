import { useEffect, useState, type CSSProperties } from 'react'
import { POSTED_QUIPS, pick } from '../lib/fun'

const FOODS = ['🍕', '🍜', '🥐', '🍣', '🌮', '🍩', '🥗', '🍔', '🧁', '🥑', '🍓', '🥟']

/**
 * A shower of food emoji and a little toast, shown on the feed right after
 * you post. Removes itself after a few seconds.
 */
export default function Celebration({
  queued,
  onDone,
}: {
  /** The post is saved but waiting for a connection. */
  queued: boolean
  onDone: () => void
}) {
  // Lazy initializers: rolled once per celebration, not on every render.
  const [pieces] = useState(makePieces)
  const [quip] = useState(() =>
    queued ? 'Saved! It’ll upload when you’re back online 📶' : pick(POSTED_QUIPS),
  )

  useEffect(() => {
    const timer = setTimeout(onDone, 3600)
    return () => clearTimeout(timer)
  }, [onDone])

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
      aria-live="polite"
    >
      {pieces.map((p, i) => (
        <span
          key={i}
          className="animate-food-fall absolute top-0"
          style={{ ...p.style, left: `${p.left}%`, fontSize: p.size }}
        >
          {p.emoji}
        </span>
      ))}
      <div className="safe-top absolute inset-x-0 top-16 flex justify-center px-6">
        <p className="animate-pop rounded-full bg-raised px-5 py-2.5 text-center text-sm font-semibold text-stone-50 shadow-2xl shadow-black/60 ring-1 ring-berry-500/40">
          {quip}
        </p>
      </div>
    </div>
  )
}

function makePieces() {
  return Array.from({ length: 28 }, () => ({
    emoji: pick(FOODS),
    left: Math.random() * 100,
    size: 22 + Math.random() * 18,
    style: {
      '--drift': `${(Math.random() - 0.5) * 120}px`,
      '--spin': `${(Math.random() - 0.5) * 720}deg`,
      '--dur': `${2 + Math.random() * 1.4}s`,
      '--delay': `${Math.random() * 0.7}s`,
    } as CSSProperties,
  }))
}
