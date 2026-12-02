import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import {
  deleteEntry,
  fetchEntry,
  updateCaption,
  type EnrichedEntry,
} from '../lib/entries'
import { useComments } from '../lib/comments'
import EntryCard from '../components/EntryCard'
import PageHeader from '../components/PageHeader'

/** A single post with its full comment thread (where comment pushes land). */
export default function Entry() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { session } = useAuth()
  const myId = session?.user.id

  const [entry, setEntry] = useState<EnrichedEntry | null | undefined>()
  const [error, setError] = useState<string | null>(null)
  const { byEntry: comments, reload: reloadComments } = useComments(
    entry ? [entry.id] : [],
  )

  const load = useCallback(async () => {
    try {
      setEntry(await fetchEntry(id))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load.')
    }
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    const channel = supabase
      .channel(`entry-${id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'entries', filter: `id=eq.${id}` },
        () => load(),
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [load, id])

  async function handleEdit(caption: string) {
    await updateCaption(id, caption)
    setEntry((prev) => prev && { ...prev, caption: caption.trim() || null })
  }

  async function handleDelete() {
    if (!entry || !confirm('Delete this post?')) return
    await deleteEntry(entry.id, entry.photoPaths)
    navigate('/', { replace: true })
  }

  const isMine = entry?.userId === myId

  return (
    <div>
      <PageHeader back="/" title="Post" />

      {error && (
        <p className="px-4 py-6 text-center text-sm text-red-400">{error}</p>
      )}

      {entry === undefined && !error && (
        <div className="animate-pulse px-3 py-4">
          <div className="aspect-square rounded-3xl bg-surface" />
        </div>
      )}

      {entry === null && (
        <div className="px-6 py-16 text-center text-stone-400">
          <p className="text-4xl">🍽️</p>
          <p className="mt-3">This post was deleted.</p>
        </div>
      )}

      {entry && myId && (
        <div className="px-3 py-4">
          <EntryCard
            id={entry.id}
            authorId={entry.userId}
            authorName={entry.authorName}
            photoUrls={entry.photoUrls}
            caption={entry.caption}
            mealType={entry.mealType}
            createdAt={entry.createdAt}
            isMine={isMine}
            onEditCaption={isMine ? handleEdit : undefined}
            onDelete={isMine ? handleDelete : undefined}
            myId={myId}
            comments={comments.get(entry.id)}
            onCommentsChanged={reloadComments}
            commentsExpanded
          />
        </div>
      )}
    </div>
  )
}
