import { useState } from 'react'
import { addComment, deleteComment } from '../lib/comments'
import { COMMENT_MAX_LENGTH, type CommentWithAuthor } from '../lib/types'
import { CloseIcon, SendIcon } from './icons'

/** How many of the latest comments show before "View all". */
const PREVIEW_COUNT = 2

/** The comment thread under a post, with a box to add your own. */
export default function Comments({
  entryId,
  comments,
  myId,
  onChanged,
  startExpanded = false,
}: {
  entryId: string
  comments: CommentWithAuthor[]
  myId: string
  /** Called after you add or delete a comment, to refresh the list. */
  onChanged: () => void
  startExpanded?: boolean
}) {
  const [expanded, setExpanded] = useState(startExpanded)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const hidden = expanded ? 0 : Math.max(0, comments.length - PREVIEW_COUNT)
  const shown = comments.slice(hidden)

  async function send() {
    const body = draft.trim()
    if (!body || busy) return
    setBusy(true)
    setError(null)
    try {
      await addComment(entryId, myId, body)
      setDraft('')
      onChanged()
    } catch (e) {
      const message = (e as { message?: unknown } | null)?.message
      setError(typeof message === 'string' ? message : 'Could not comment.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(c: CommentWithAuthor) {
    if (!confirm('Delete this comment?')) return
    try {
      await deleteComment(c.id)
      onChanged()
    } catch {
      setError('Could not delete that comment.')
    }
  }

  return (
    <div className="border-t border-line px-4 pb-3 pt-2.5">
      {hidden > 0 && (
        <button
          onClick={() => setExpanded(true)}
          className="mb-1.5 text-[13px] font-medium text-stone-500"
        >
          View all {comments.length} comments
        </button>
      )}

      {shown.length > 0 && (
        <ul className="mb-2.5 space-y-1.5">
          {shown.map((c) => (
            <li key={c.id} className="group flex items-start gap-2">
              <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[14px] leading-snug text-stone-200">
                <span className="mr-1.5 font-semibold text-stone-50">
                  {c.authorName}
                </span>
                {c.body}
                <span className="ml-1.5 text-[11px] text-stone-500">
                  {shortAgo(c.created_at)}
                </span>
              </p>
              {c.user_id === myId && (
                <button
                  onClick={() => remove(c)}
                  aria-label="Delete comment"
                  className="-mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-stone-600 transition active:bg-white/10 active:text-red-400"
                >
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
        className="flex items-center gap-2"
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={COMMENT_MAX_LENGTH}
          enterKeyHint="send"
          placeholder="Add a comment…"
          className="min-w-0 flex-1 rounded-full border border-line bg-raised px-4 py-2 text-base outline-none transition placeholder:text-stone-600 focus:border-berry-500/70"
        />
        {draft.trim() && (
          <button
            type="submit"
            disabled={busy}
            aria-label="Post comment"
            className="bg-brand flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white shadow-md shadow-berry-600/35 transition active:scale-95 disabled:opacity-50"
          >
            <SendIcon className="h-4 w-4" />
          </button>
        )}
      </form>
      {error && <p className="mt-1.5 text-xs text-red-400">{error}</p>}
    </div>
  )
}

/** Compact relative time: "now", "20m", "3h", "2d", "5w". */
function shortAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  return days < 7 ? `${days}d` : `${Math.floor(days / 7)}w`
}
