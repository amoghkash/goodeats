import { useMemo, useState } from 'react'
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import type { EnrichedEntry } from '../lib/entries'
import { dayKey } from '../lib/streaks'
import { BackIcon, ChevronRightIcon } from './icons'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/**
 * A month grid where each day shows a thumbnail of that day's first meal.
 * Tap a day to see everything logged on it.
 */
export default function CalendarView({
  entries,
  onSelectDay,
}: {
  entries: EnrichedEntry[]
  onSelectDay: (entries: EnrichedEntry[]) => void
}) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()))

  // Day key → that day's posts, earliest first.
  const byDay = useMemo(() => {
    const map = new Map<string, EnrichedEntry[]>()
    for (const e of entries) {
      const key = dayKey(e.createdAt)
      map.set(key, [e, ...(map.get(key) ?? [])])
    }
    return map
  }, [entries])

  const earliest = useMemo(() => {
    const last = entries.at(-1) // entries arrive newest first
    return startOfMonth(last ? new Date(last.createdAt) : new Date())
  }, [entries])

  const days = eachDayOfInterval({
    start: startOfWeek(month),
    end: endOfWeek(endOfMonth(month)),
  })
  const loggedThisMonth = days.filter(
    (d) => isSameMonth(d, month) && byDay.has(dayKey(d)),
  ).length

  const canGoBack = isAfter(month, earliest)
  const canGoForward = isAfter(startOfMonth(new Date()), month)

  return (
    <div className="px-3 pb-6">
      <div className="mb-3 flex items-center gap-2 px-1">
        <button
          onClick={() => setMonth((m) => addMonths(m, -1))}
          disabled={!canGoBack}
          aria-label="Previous month"
          className="flex h-9 w-9 items-center justify-center rounded-full text-stone-300 transition active:bg-white/10 disabled:opacity-25"
        >
          <BackIcon className="h-5 w-5" />
        </button>
        <div className="flex-1 text-center">
          <p className="font-display text-xl font-semibold">
            {format(month, 'MMMM yyyy')}
          </p>
          <p className="text-[11px] text-stone-500">
            {loggedThisMonth === 1
              ? '1 day logged'
              : `${loggedThisMonth} days logged`}
          </p>
        </div>
        <button
          onClick={() => setMonth((m) => addMonths(m, 1))}
          disabled={!canGoForward}
          aria-label="Next month"
          className="flex h-9 w-9 items-center justify-center rounded-full text-stone-300 transition active:bg-white/10 disabled:opacity-25"
        >
          <ChevronRightIcon className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map((d, i) => (
          <p
            key={i}
            className="pb-1 text-center text-[10px] font-semibold uppercase tracking-wider text-stone-600"
          >
            {d}
          </p>
        ))}

        {days.map((day) => {
          const inMonth = isSameMonth(day, month)
          const posts = inMonth ? (byDay.get(dayKey(day)) ?? []) : []
          const thumb = posts[0]?.photoUrls[0]
          const today = isToday(day)

          if (!inMonth) return <span key={day.toISOString()} />

          return (
            <button
              key={day.toISOString()}
              onClick={() => posts.length > 0 && onSelectDay(posts)}
              disabled={posts.length === 0}
              aria-label={`${format(day, 'MMMM d')}: ${posts.length} meals`}
              className={`relative aspect-square overflow-hidden rounded-xl transition active:scale-95 disabled:active:scale-100 ${
                thumb ? 'bg-raised' : 'bg-surface'
              } ${today ? 'ring-2 ring-berry-500' : 'ring-1 ring-line'}`}
            >
              {thumb && (
                <img
                  src={thumb}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
              <span
                className={`absolute left-1 top-0.5 text-[11px] font-semibold ${
                  thumb
                    ? 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]'
                    : today
                      ? 'text-berry-300'
                      : 'text-stone-500'
                }`}
              >
                {format(day, 'd')}
              </span>
              {posts.length > 1 && (
                <span className="absolute bottom-0.5 right-0.5 rounded-full bg-black/60 px-1.5 text-[10px] font-bold leading-4 text-white">
                  {posts.length}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
