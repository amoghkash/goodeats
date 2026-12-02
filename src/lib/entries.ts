import { PHOTO_BUCKET, supabase } from './supabase'
import type { Entry, MealType, Profile } from './types'

export interface EnrichedEntry {
  id: string
  userId: string
  authorName: string
  photoPaths: string[]
  photoUrls: string[]
  caption: string | null
  mealType: MealType
  createdAt: string
}

export async function fetchProfiles(): Promise<Profile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name')
    .order('display_name')
  if (error) throw error
  return (data ?? []) as Profile[]
}

const ENTRY_COLUMNS = 'id, user_id, photo_paths, caption, meal_type, created_at'

/** Fetch entries (optionally just one user's), newest first, with signed photo URLs. */
export async function fetchEntries(userId?: string): Promise<EnrichedEntry[]> {
  let query = supabase.from('entries').select(ENTRY_COLUMNS)
  if (userId) query = query.eq('user_id', userId)
  const [profiles, { data, error }] = await Promise.all([
    fetchProfiles(),
    query.order('created_at', { ascending: false }),
  ])
  if (error) throw error
  return enrich((data ?? []) as Entry[], profiles)
}

/** Fetch a single post (e.g. when opening one from a notification). */
export async function fetchEntry(id: string): Promise<EnrichedEntry | null> {
  const { data, error } = await supabase
    .from('entries')
    .select(ENTRY_COLUMNS)
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const [entry] = await enrich([data as Entry], await fetchProfiles())
  return entry
}

/** Attach author names and signed photo URLs to raw entry rows. */
async function enrich(
  rows: Entry[],
  profiles: Profile[],
): Promise<EnrichedEntry[]> {
  if (rows.length === 0) return []
  const names = new Map<string, string>(
    profiles.map((p) => [p.id, p.display_name]),
  )

  // Batch-sign every photo path across all entries (valid for 1 hour).
  const allPaths = rows.flatMap((r) => r.photo_paths)
  const { data: signed } = await supabase.storage
    .from(PHOTO_BUCKET)
    .createSignedUrls(allPaths, 60 * 60)
  const urlByPath = new Map<string, string>()
  signed?.forEach((s) => {
    if (s.signedUrl && s.path) urlByPath.set(s.path, s.signedUrl)
  })

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    authorName: names.get(r.user_id) ?? 'Someone',
    photoPaths: r.photo_paths,
    photoUrls: r.photo_paths.map((p) => urlByPath.get(p) ?? ''),
    caption: r.caption,
    mealType: r.meal_type,
    createdAt: r.created_at,
  }))
}

/** Update an entry's caption (empty string clears it). RLS allows own entries only. */
export async function updateCaption(id: string, caption: string): Promise<void> {
  const { error } = await supabase
    .from('entries')
    .update({ caption: caption.trim() || null })
    .eq('id', id)
  if (error) throw error
}

/** Delete an entry and all its photos. RLS allows own entries only. */
export async function deleteEntry(
  id: string,
  photoPaths: string[],
): Promise<void> {
  if (photoPaths.length > 0) {
    await supabase.storage.from(PHOTO_BUCKET).remove(photoPaths)
  }
  const { error } = await supabase.from('entries').delete().eq('id', id)
  if (error) throw error
}
