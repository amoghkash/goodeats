import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { fetchProfiles } from './entries'
import type { Comment, CommentWithAuthor } from './types'

/** Every comment on the given posts, oldest first, grouped by post id. */
export async function fetchComments(
  entryIds: string[],
): Promise<Map<string, CommentWithAuthor[]>> {
  const byEntry = new Map<string, CommentWithAuthor[]>()
  if (entryIds.length === 0) return byEntry

  const [profiles, { data, error }] = await Promise.all([
    fetchProfiles(),
    supabase
      .from('comments')
      .select('id, entry_id, user_id, body, created_at')
      .in('entry_id', entryIds)
      .order('created_at', { ascending: true }),
  ])
  if (error) throw error

  const names = new Map(profiles.map((p) => [p.id, p.display_name]))
  for (const c of (data ?? []) as Comment[]) {
    const list = byEntry.get(c.entry_id) ?? []
    list.push({ ...c, authorName: names.get(c.user_id) ?? 'Someone' })
    byEntry.set(c.entry_id, list)
  }
  return byEntry
}

export async function addComment(
  entryId: string,
  userId: string,
  body: string,
): Promise<void> {
  const { error } = await supabase
    .from('comments')
    .insert({ entry_id: entryId, user_id: userId, body: body.trim() })
  if (error) throw error
}

/** Delete one of your comments. RLS allows own comments only. */
export async function deleteComment(id: string): Promise<void> {
  const { error } = await supabase.from('comments').delete().eq('id', id)
  if (error) throw error
}

const EMPTY = new Map<string, CommentWithAuthor[]>()

/**
 * Comments for a set of posts, kept live via Realtime. Loaded separately from
 * the posts so a new comment doesn't re-sign (and re-download) every photo.
 */
export function useComments(entryIds: string[]) {
  const key = entryIds.join(',')
  const [byEntry, setByEntry] = useState(EMPTY)

  const reload = useCallback(async () => {
    try {
      setByEntry(await fetchComments(key ? key.split(',') : []))
    } catch {
      // Keep whatever we had; the next change will retry.
    }
  }, [key])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload()
    const channel = supabase
      .channel(`comments-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comments' },
        () => reload(),
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [reload])

  return { byEntry, reload }
}
