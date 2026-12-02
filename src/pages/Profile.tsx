import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { Link, useParams } from 'react-router-dom'
import { format } from 'date-fns'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import {
  deleteEntry,
  fetchEntries,
  fetchProfiles,
  updateCaption,
  type EnrichedEntry,
} from '../lib/entries'
import { useComments } from '../lib/comments'
import { bestStreak, currentStreak, dayKey } from '../lib/streaks'
import EntryCard from '../components/EntryCard'
import PageHeader from '../components/PageHeader'
import Avatar from '../components/Avatar'
import CalendarView from '../components/CalendarView'
import {
  CalendarIcon,
  CloseIcon,
  GridIcon,
  StackIcon,
} from '../components/icons'
import { MEAL_EMOJI } from '../lib/types'

type View = 'grid' | 'calendar'

const VIEWS = [
  ['grid', 'Grid', GridIcon],
  ['calendar', 'Calendar', CalendarIcon],
] as const

export default function Profile() {
  const { id = '' } = useParams()
  const { session } = useAuth()
  const myId = session?.user.id
  const isMe = id === myId

  const [name, setName] = useState<string>('')
  const [entries, setEntries] = useState<EnrichedEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<View>('grid')
  /** Posts open in the overlay: one from the grid, or a whole calendar day. */
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const load = useCallback(async () => {
    try {
      const [profiles, rows] = await Promise.all([
        fetchProfiles(),
        fetchEntries(id),
      ])
      setName(profiles.find((p) => p.id === id)?.display_name ?? 'Someone')
      setError(null)
      setEntries(rows)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load.')
      setEntries([])
    }
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    const channel = supabase
      .channel(`profile-${id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'entries' },
        () => load(),
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [load, id])

  async function handleEdit(entryId: string, caption: string) {
    await updateCaption(entryId, caption)
    setEntries(
      (prev) =>
        prev?.map((e) =>
          e.id === entryId ? { ...e, caption: caption.trim() || null } : e,
        ) ?? prev,
    )
  }

  async function handleDelete(entry: EnrichedEntry) {
    if (!confirm('Delete this post?')) return
    setSelectedIds((prev) => prev.filter((x) => x !== entry.id))
    setEntries((prev) => prev?.filter((e) => e.id !== entry.id) ?? prev)
    await deleteEntry(entry.id, entry.photoPaths)
  }

  const count = entries?.length ?? 0
  const days = useMemo(
    () => new Set((entries ?? []).map((e) => dayKey(e.createdAt))),
    [entries],
  )
  const streak = currentStreak(days)
  const best = bestStreak(days)

  // Oldest first, so a calendar day reads in the order it happened.
  const selected = (entries ?? [])
    .filter((e) => selectedIds.includes(e.id))
    .reverse()
  const { byEntry: comments, reload: reloadComments } = useComments(
    selected.map((e) => e.id),
  )

  return (
    <div>
      <PageHeader back title={name || 'Profile'} />

      <div className="relative flex flex-col items-center overflow-hidden px-4 pb-6 pt-8 text-center">
        <div className="bg-brand pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full opacity-25 blur-3xl" />
        <Avatar id={id} name={name || '?'} size="lg" ring />
        <p className="mt-4 font-display text-3xl font-semibold tracking-tight">
          {name}
        </p>
        {isMe && (
          <span className="mt-1.5 rounded-full bg-raised px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400 ring-1 ring-line">
            You
          </span>
        )}
        <div className="mt-5 flex gap-2">
          <Stat value={count} label={count === 1 ? 'Meal' : 'Meals'} />
          <Stat
            value={
              streak > 0 ? (
                <>
                  <span className="animate-flicker">🔥</span> {streak}
                </>
              ) : (
                0
              )
            }
            label="Day streak"
          />
          <Stat value={best} label="Best streak" />
        </div>
      </div>

      {error && (
        <p className="px-4 py-6 text-center text-sm text-red-400">{error}</p>
      )}

      {entries === null && (
        <div className="grid animate-pulse grid-cols-3 gap-1.5 px-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="aspect-square rounded-xl bg-surface" />
          ))}
        </div>
      )}

      {entries !== null && entries.length === 0 && !error && (
        <div className="px-6 py-10 text-center text-stone-400">
          <p className="text-4xl">🍽️</p>
          <p className="mt-3">
            {isMe ? 'You haven’t' : `${name} hasn’t`} logged any meals yet.
          </p>
          {isMe && (
            <Link
              to="/add"
              className="bg-brand mt-5 inline-block rounded-full px-6 py-3 font-semibold text-white shadow-lg shadow-berry-600/35"
            >
              Log a meal
            </Link>
          )}
        </div>
      )}

      {entries && entries.length > 0 && (
        <div className="mx-3 mb-3 grid grid-cols-2 rounded-2xl bg-surface p-1 ring-1 ring-line">
          {VIEWS.map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => setView(key)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-semibold transition ${
                view === key
                  ? 'bg-raised text-stone-50 shadow-sm'
                  : 'text-stone-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      )}

      {entries && entries.length > 0 && view === 'grid' && (
        <div className="grid grid-cols-3 gap-1.5 px-3 pb-6">
          {entries.map((e) => (
            <button
              key={e.id}
              onClick={() => setSelectedIds([e.id])}
              className="animate-rise relative aspect-square overflow-hidden rounded-xl bg-surface transition active:scale-[0.97]"
            >
              <img
                src={e.photoUrls[0]}
                alt={e.caption ?? 'Meal'}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <span className="absolute bottom-1 left-1 text-sm drop-shadow">
                {MEAL_EMOJI[e.mealType]}
              </span>
              {e.photoUrls.length > 1 && (
                <span className="absolute right-1.5 top-1.5 text-white drop-shadow">
                  <StackIcon className="h-4 w-4" />
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {entries && entries.length > 0 && view === 'calendar' && (
        <CalendarView
          entries={entries}
          onSelectDay={(day) => setSelectedIds(day.map((e) => e.id))}
        />
      )}

      {selected.length > 0 && myId && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-md"
          onClick={() => setSelectedIds([])}
        >
          <div className="safe-top flex items-center gap-3 px-4 py-3">
            {selected.length > 1 && (
              <p className="min-w-0 flex-1 truncate font-display text-lg font-semibold">
                {format(new Date(selected[0].createdAt), 'EEEE, MMMM d')}
              </p>
            )}
            <button
              onClick={() => setSelectedIds([])}
              aria-label="Close"
              className="ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-stone-100"
            >
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>
          <div
            className="mx-auto max-w-md space-y-4 px-3 pb-10"
            onClick={(e) => e.stopPropagation()}
          >
            {selected.map((entry) => (
              <EntryCard
                key={entry.id}
                id={entry.id}
                authorId={entry.userId}
                authorName={entry.authorName}
                photoUrls={entry.photoUrls}
                caption={entry.caption}
                mealType={entry.mealType}
                createdAt={entry.createdAt}
                isMine={isMe}
                showAuthor={false}
                onEditCaption={
                  isMe ? (caption) => handleEdit(entry.id, caption) : undefined
                }
                onDelete={isMe ? () => handleDelete(entry) : undefined}
                myId={myId}
                comments={comments.get(entry.id)}
                onCommentsChanged={reloadComments}
                commentsExpanded
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function Stat({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="min-w-[88px] rounded-2xl bg-surface px-3 py-2.5 ring-1 ring-line">
      <p className="font-display text-2xl font-semibold">{value}</p>
      <p className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
        {label}
      </p>
    </div>
  )
}
