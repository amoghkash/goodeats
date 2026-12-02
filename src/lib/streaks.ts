import { useCallback, useEffect, useState } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { supabase } from './supabase'

/** A calendar day in the viewer's local time zone, e.g. "2026-12-02". */
export function dayKey(date: Date | string): string {
  return format(typeof date === 'string' ? new Date(date) : date, 'yyyy-MM-dd')
}

/**
 * Consecutive logged days ending today. A streak isn't broken until a whole
 * day passes without a post, so if today is still empty we count back from
 * yesterday.
 */
export function currentStreak(days: Set<string>, today = new Date()): number {
  let cursor = today
  if (!days.has(dayKey(cursor))) cursor = addDays(cursor, -1)
  let count = 0
  while (days.has(dayKey(cursor))) {
    count++
    cursor = addDays(cursor, -1)
  }
  return count
}

/** The longest run of consecutive logged days ever. */
export function bestStreak(days: Set<string>): number {
  const sorted = [...days].sort()
  let best = 0
  let run = 0
  let prev: string | null = null
  for (const d of sorted) {
    run = prev && dayKey(addDays(parseISO(prev), 1)) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

export function intersect(a: Set<string>, b: Set<string>): Set<string> {
  return new Set([...a].filter((d) => b.has(d)))
}

/** Logged days per person (user id → set of day keys), kept live. */
export function useLogDays() {
  const [byUser, setByUser] = useState<Map<string, Set<string>> | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('entries')
      .select('user_id, created_at')
      // Newest first, so if the API's row cap ever kicks in it trims old days.
      .order('created_at', { ascending: false })
    if (error) return
    const next = new Map<string, Set<string>>()
    for (const row of data ?? []) {
      const set = next.get(row.user_id) ?? new Set<string>()
      set.add(dayKey(row.created_at))
      next.set(row.user_id, set)
    }
    setByUser(next)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    const channel = supabase
      .channel(`log-days-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'entries' },
        () => load(),
      )
      .subscribe()
    // Roll over at midnight even if nothing changes.
    const timer = setInterval(load, 5 * 60_000)
    return () => {
      supabase.removeChannel(channel)
      clearInterval(timer)
    }
  }, [load])

  return byUser
}
