import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import {
  deleteEntry,
  fetchEntries,
  fetchProfiles,
  updateCaption,
  type EnrichedEntry,
} from '../lib/entries'
import EntryCard from '../components/EntryCard'
import PageHeader from '../components/PageHeader'
import NotesStrip from '../components/NotesStrip'
import StreakCard from '../components/StreakCard'
import PendingUploads from '../components/PendingUploads'
import Celebration from '../components/Celebration'
import { useComments } from '../lib/comments'
import { greeting } from '../lib/fun'

export default function Feed() {
  const { session } = useAuth()
  const myId = session?.user.id
  const [entries, setEntries] = useState<EnrichedEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { byEntry: comments, reload: reloadComments } = useComments(
    entries?.map((e) => e.id) ?? [],
  )
  const [myName, setMyName] = useState<string>()

  // Arriving from the Add screen: throw some food in the air.
  const location = useLocation()
  const navigate = useNavigate()
  const [celebrate] = useState<'posted' | 'queued' | null>(
    () => (location.state as { celebrate?: 'posted' | 'queued' } | null)?.celebrate ?? null,
  )
  const [showCelebration, setShowCelebration] = useState(celebrate !== null)
  const endCelebration = useCallback(() => setShowCelebration(false), [])

  useEffect(() => {
    // Clear it so a refresh or back-navigation doesn't celebrate again.
    if (celebrate) navigate('.', { replace: true, state: null })
  }, [celebrate, navigate])

  useEffect(() => {
    if (!myId) return
    fetchProfiles().then(
      (ps) => setMyName(ps.find((p) => p.id === myId)?.display_name),
      () => {},
    )
  }, [myId])

  const load = useCallback(async () => {
    try {
      const rows = await fetchEntries()
      setError(null)
      setEntries(rows)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load.')
      setEntries([])
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    const channel = supabase
      .channel('home-feed')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'entries' },
        () => load(),
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [load])

  async function handleEdit(id: string, caption: string) {
    await updateCaption(id, caption)
    setEntries(
      (prev) =>
        prev?.map((e) =>
          e.id === id ? { ...e, caption: caption.trim() || null } : e,
        ) ?? prev,
    )
  }

  async function handleDelete(entry: EnrichedEntry) {
    if (!confirm('Delete this post?')) return
    setEntries((prev) => prev?.filter((e) => e.id !== entry.id) ?? prev)
    await deleteEntry(entry.id, entry.photoPaths)
  }

  return (
    <div>
      <PageHeader>
        <h1 className="text-brand font-display text-[24px] font-bold leading-none tracking-tight">
          GoodEats
        </h1>
        <p className="mt-1 truncate text-[12px] font-medium text-stone-500">
          {greeting(myName)}
        </p>
      </PageHeader>

      {showCelebration && celebrate && (
        <Celebration queued={celebrate === 'queued'} onDone={endCelebration} />
      )}

      <NotesStrip />
      <StreakCard />
      <PendingUploads />

      {error && (
        <p className="px-4 py-6 text-center text-sm text-red-400">{error}</p>
      )}

      {entries === null && (
        <div className="space-y-4 px-3 py-4">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="animate-pulse overflow-hidden rounded-3xl bg-surface ring-1 ring-line"
            >
              <div className="flex items-center gap-3 px-4 py-3">
                <span className="h-9 w-9 rounded-full bg-raised" />
                <span className="h-3 w-28 rounded-full bg-raised" />
              </div>
              <div className="aspect-square bg-raised" />
            </div>
          ))}
        </div>
      )}

      {entries !== null && entries.length === 0 && !error && (
        <div className="animate-rise flex flex-col items-center px-8 py-20 text-center">
          <span className="bg-brand flex h-20 w-20 items-center justify-center rounded-[28px] text-4xl shadow-xl shadow-berry-600/30">
            🍽️
          </span>
          <p className="mt-5 font-display text-2xl font-semibold">
            Nothing on the table yet
          </p>
          <p className="mt-2 text-sm text-stone-400">
            Snap your next meal and it’ll show up here for both of you.
          </p>
          <Link
            to="/add"
            className="bg-brand mt-6 rounded-full px-6 py-3 font-semibold text-white shadow-lg shadow-berry-600/35 transition active:scale-[0.98]"
          >
            Log a meal
          </Link>
        </div>
      )}

      {entries && entries.length > 0 && (
        <div className="space-y-4 px-3 py-4">
          {entries.map((e) => (
            <EntryCard
              key={e.id}
              id={e.id}
              authorId={e.userId}
              authorName={e.authorName}
              photoUrls={e.photoUrls}
              caption={e.caption}
              mealType={e.mealType}
              createdAt={e.createdAt}
              isMine={e.userId === myId}
              onEditCaption={
                e.userId === myId
                  ? (caption) => handleEdit(e.id, caption)
                  : undefined
              }
              onDelete={e.userId === myId ? () => handleDelete(e) : undefined}
              myId={myId}
              comments={comments.get(e.id)}
              onCommentsChanged={reloadComments}
            />
          ))}
        </div>
      )}
    </div>
  )
}
