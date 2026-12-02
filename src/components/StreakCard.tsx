import { useEffect, useState } from 'react'
import { useAuth } from '../lib/auth'
import { fetchProfiles } from '../lib/entries'
import { currentStreak, dayKey, intersect, useLogDays } from '../lib/streaks'
import { streakMilestone } from '../lib/fun'
import type { Profile } from '../lib/types'
import Avatar from './Avatar'

/**
 * Your shared streak (days in a row you've *both* logged), with who has
 * already logged today so you can see whether it's safe yet.
 */
export default function StreakCard() {
  const { session } = useAuth()
  const myId = session?.user.id
  const byUser = useLogDays()
  const [people, setPeople] = useState<Profile[]>([])

  useEffect(() => {
    fetchProfiles().then(setPeople, () => {})
  }, [])

  if (!myId || !byUser || people.length === 0) return null

  // You first, then your friend.
  const ordered = [...people].sort(
    (a, b) => Number(b.id === myId) - Number(a.id === myId),
  )
  const sets = ordered.map((p) => byUser.get(p.id) ?? new Set<string>())
  const together = sets.reduce(intersect)
  const streak = currentStreak(together)
  const today = dayKey(new Date())
  const loggedToday = ordered.map((p, i) => ({ p, done: sets[i].has(today) }))
  const everyoneDone = loggedToday.every((x) => x.done)
  const waitingOn = loggedToday.filter((x) => !x.done)

  const milestone = streakMilestone(streak)
  let hint: string
  if (streak === 0) {
    hint =
      ordered.length > 1
        ? 'Both log a meal today to start a streak'
        : 'Log a meal today to start a streak'
  } else if (everyoneDone) {
    hint = milestone ?? 'Safe for today 🎉'
  } else {
    const names = waitingOn.map((x) => (x.p.id === myId ? 'you' : x.p.display_name))
    hint = `Waiting on ${names.join(' & ')} today`
  }

  return (
    <section
      className={`animate-rise mx-3 mt-3 flex items-center gap-3 rounded-3xl px-4 py-3 ring-1 ${
        milestone
          ? 'bg-linear-to-r from-berry-900/60 to-surface ring-berry-500/40'
          : 'bg-surface ring-line'
      }`}
    >
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-2xl ${
          streak > 0 ? 'bg-berry-500/15' : 'bg-raised grayscale'
        }`}
      >
        <span className={streak > 0 ? 'animate-flicker' : ''}>🔥</span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-display text-lg font-semibold leading-tight">
          {streak > 0
            ? `${streak}-day streak${ordered.length > 1 ? ' together' : ''}`
            : 'No streak yet'}
        </p>
        <p className="truncate text-xs text-stone-500">{hint}</p>
      </div>
      <div className="flex shrink-0 -space-x-2">
        {loggedToday.map(({ p, done }) => (
          <span
            key={p.id}
            className={`relative rounded-full ring-2 ring-surface transition ${
              done ? '' : 'opacity-35 grayscale'
            }`}
            title={`${p.display_name}${done ? ' logged today' : ' hasn’t logged today'}`}
          >
            <Avatar id={p.id} name={p.display_name} />
            {done && (
              <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-bold text-white ring-2 ring-surface">
                ✓
              </span>
            )}
          </span>
        ))}
      </div>
    </section>
  )
}
