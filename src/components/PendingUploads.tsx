import { useEffect, useState } from 'react'
import { useAuth } from '../lib/auth'
import {
  discardPost,
  flushQueue,
  retryPost,
  usePendingPosts,
  type PendingPost,
} from '../lib/uploadQueue'
import { MEAL_EMOJI } from '../lib/types'
import { CloudUploadIcon } from './icons'

/** Posts saved on this phone that haven't reached the server yet. */
export default function PendingUploads() {
  const { session } = useAuth()
  const myId = session?.user.id
  const { posts, uploading } = usePendingPosts(myId)
  const online = useOnline()

  if (!myId || posts.length === 0) return null

  const waiting = posts.filter((p) => !p.failed)
  const failed = posts.filter((p) => p.failed)

  let status: string
  if (uploading) status = 'Uploading…'
  else if (!online) status = 'Offline — will upload when you’re back online'
  else status = 'Will retry in a moment'

  return (
    <section className="animate-rise mx-3 mt-3 space-y-2">
      {waiting.length > 0 && (
        <div className="flex items-center gap-3 rounded-3xl bg-surface px-4 py-3 ring-1 ring-berry-500/30">
          <CloudUploadIcon
            className={`h-6 w-6 shrink-0 text-berry-400 ${uploading ? 'animate-pulse' : ''}`}
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              {waiting.length === 1
                ? '1 meal waiting to upload'
                : `${waiting.length} meals waiting to upload`}
            </p>
            <p className="truncate text-xs text-stone-500">{status}</p>
          </div>
          <Thumbs posts={waiting} />
          {online && !uploading && (
            <button
              onClick={() => void flushQueue(myId)}
              className="shrink-0 rounded-full bg-raised px-3 py-1.5 text-xs font-semibold text-stone-200 ring-1 ring-line"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {failed.map((p) => (
        <div
          key={p.id}
          className="flex items-center gap-3 rounded-3xl bg-surface px-4 py-3 ring-1 ring-red-500/30"
        >
          <Thumbs posts={[p]} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              {MEAL_EMOJI[p.mealType]} Couldn’t post this meal
            </p>
            <p className="truncate text-xs text-red-400/80">{p.lastError}</p>
          </div>
          <button
            onClick={() => {
              if (confirm('Discard this meal? Its photos will be deleted.')) {
                void discardPost(p.id)
              }
            }}
            className="shrink-0 rounded-full px-2 py-1.5 text-xs font-semibold text-stone-400"
          >
            Discard
          </button>
          <button
            onClick={() => void retryPost(p.id, myId)}
            className="shrink-0 rounded-full bg-raised px-3 py-1.5 text-xs font-semibold text-stone-200 ring-1 ring-line"
          >
            Retry
          </button>
        </div>
      ))}
    </section>
  )
}

/** First photo of each post, from the copy saved on the device. */
function Thumbs({ posts }: { posts: PendingPost[] }) {
  return (
    <div className="flex shrink-0 -space-x-3">
      {posts.slice(0, 3).map((p) => (
        <Thumb key={p.id} blob={p.photos[0]?.blob} />
      ))}
    </div>
  )
}

function Thumb({ blob }: { blob: Blob | undefined }) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!blob) return
    const next = URL.createObjectURL(blob)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [blob])

  if (!url) return null
  return (
    <img
      src={url}
      alt=""
      className="h-9 w-9 rounded-xl object-cover ring-2 ring-surface"
    />
  )
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}
