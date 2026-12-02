// Scheduled (cron) function: nudge anyone who hasn't logged a meal today, and
// tell them how long a streak they're about to lose.
// Schedule it for an evening hour via pg_cron (see README).
import { admin, sendToUsers, type PushPayload } from '../_shared/webpush.ts'

// Days are counted in US Eastern (UTC-5), matching when the reminder runs.
const EASTERN_OFFSET_MS = 5 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** The Eastern calendar day an instant falls on, e.g. "2026-12-02". */
function easternDay(ms: number): string {
  return new Date(ms - EASTERN_OFFSET_MS).toISOString().slice(0, 10)
}

/** Consecutive logged days ending yesterday (today is still open). */
function streakBefore(today: number, days: Set<string>): number {
  let count = 0
  let cursor = today - DAY_MS
  while (days.has(easternDay(cursor))) {
    count++
    cursor -= DAY_MS
  }
  return count
}

Deno.serve(async () => {
  try {
    const now = Date.now()
    const today = easternDay(now)

    // A year is plenty of history for a streak.
    const { data: recent } = await admin
      .from('entries')
      .select('user_id, created_at')
      .gte('created_at', new Date(now - 366 * DAY_MS).toISOString())
      // Newest first, so if the API's row cap ever kicks in it trims old days.
      .order('created_at', { ascending: false })

    const daysByUser = new Map<string, Set<string>>()
    for (const e of recent ?? []) {
      const set = daysByUser.get(e.user_id) ?? new Set<string>()
      set.add(easternDay(new Date(e.created_at).getTime()))
      daysByUser.set(e.user_id, set)
    }

    const { data: profiles } = await admin.from('profiles').select('id')
    const toRemind = (profiles ?? [])
      .map((p) => p.id as string)
      .filter((id) => !daysByUser.get(id)?.has(today))

    let sent = 0
    let pruned = 0
    for (const id of toRemind) {
      const streak = streakBefore(now, daysByUser.get(id) ?? new Set())
      const payload: PushPayload =
        streak > 1
          ? {
              title: `Don’t break your ${streak}-day streak 🔥`,
              body: 'You haven’t logged anything today. Tap to add a meal.',
              url: '/add',
            }
          : {
              title: 'Don’t forget to log your meals 🍴',
              body: 'What did you eat today? Tap to add it.',
              url: '/add',
            }
      const result = await sendToUsers([id], payload)
      sent += result.sent
      pruned += result.pruned
    }

    return Response.json({ ok: true, reminded: toRemind.length, sent, pruned })
  } catch (err) {
    console.error(err)
    return Response.json({ ok: false, error: String(err) }, { status: 500 })
  }
})
