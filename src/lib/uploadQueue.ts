import { useEffect, useSyncExternalStore } from 'react'
import { PHOTO_BUCKET, supabase } from './supabase'
import type { MealType } from './types'

/**
 * Offline-safe posting. Every post is written to IndexedDB *before* it's
 * uploaded, so a dropped connection (spotty restaurant Wi-Fi, a subway) can't
 * lose it. Anything still queued is retried whenever the app is open and back
 * online. (iOS has no Background Sync, so retries happen while the app runs.)
 */

export interface PendingPost {
  /** Becomes the entry's id, so a retry can never post the same meal twice. */
  id: string
  userId: string
  mealType: MealType
  caption: string | null
  /** When it was logged, so streaks and the calendar use the real time. */
  createdAt: string
  photos: { path: string; blob: Blob }[]
  /** Set when the server rejected the post outright; it waits for the user. */
  failed?: boolean
  lastError?: string
}

interface QueueState {
  posts: PendingPost[]
  uploading: boolean
}

// ---------------------------------------------------------------------------
// Tiny external store (read with useSyncExternalStore)
// ---------------------------------------------------------------------------

let state: QueueState = { posts: [], uploading: false }
/** Posts being uploaded right now by submitPost, so a flush skips them. */
const inFlight = new Set<string>()
const listeners = new Set<() => void>()

function setState(patch: Partial<QueueState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function upsertLocal(post: PendingPost) {
  setState({ posts: [...state.posts.filter((p) => p.id !== post.id), post] })
}

function removeLocal(id: string) {
  setState({ posts: state.posts.filter((p) => p.id !== id) })
}

// ---------------------------------------------------------------------------
// IndexedDB
// ---------------------------------------------------------------------------

const DB_NAME = 'goodeats-uploads'
const STORE = 'posts'
let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  dbPromise.catch(() => {
    dbPromise = null
  })
  return dbPromise
}

async function tx<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode)
    const req = run(t.objectStore(STORE))
    t.oncomplete = () => resolve(req.result)
    t.onerror = () => reject(t.error)
    t.onabort = () => reject(t.error)
  })
}

const idbAll = () => tx<PendingPost[]>('readonly', (s) => s.getAll())
const idbPut = (post: PendingPost) => tx('readwrite', (s) => s.put(post))
const idbDelete = (id: string) => tx('readwrite', (s) => s.delete(id))

// ---------------------------------------------------------------------------
// Uploading
// ---------------------------------------------------------------------------

function messageOf(err: unknown): string {
  if (err instanceof Error) return err.message
  if (err && typeof err === 'object' && 'message' in err) {
    return String((err as { message: unknown }).message)
  }
  return String(err)
}

/** True for failures worth retrying later (offline, timeouts, server hiccups). */
export function isTransientError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const status = Number(
    (err as { status?: unknown; statusCode?: unknown })?.status ??
      (err as { statusCode?: unknown })?.statusCode,
  )
  if (status >= 500 || status === 408 || status === 429) return true
  return /failed to fetch|load failed|network|timed? ?out|aborted|jwt/i.test(
    messageOf(err),
  )
}

/**
 * Upload a post's photos, then create its entry. Safe to call repeatedly:
 * photos that already made it up and an entry that already exists both count
 * as done.
 */
async function uploadPost(post: PendingPost): Promise<void> {
  for (const photo of post.photos) {
    const { error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(photo.path, photo.blob, {
        contentType: 'image/jpeg',
        upsert: false,
      })
    if (error && !/already exists|duplicate/i.test(error.message)) throw error
  }

  const { error } = await supabase.from('entries').insert({
    id: post.id,
    user_id: post.userId,
    photo_paths: post.photos.map((p) => p.path),
    caption: post.caption,
    meal_type: post.mealType,
    created_at: post.createdAt,
  })
  if (error && error.code !== '23505') throw error // 23505: already posted
}

async function forget(post: PendingPost, removePhotos: boolean) {
  removeLocal(post.id)
  await idbDelete(post.id).catch(() => {})
  if (removePhotos) {
    await supabase.storage
      .from(PHOTO_BUCKET)
      .remove(post.photos.map((p) => p.path))
      .catch(() => {})
  }
}

/**
 * Post a meal. Resolves 'posted' when it's live, or 'queued' when the
 * connection dropped and it'll go up automatically later. Throws if the
 * server rejected it (nothing is left queued in that case).
 */
export async function submitPost(
  post: PendingPost,
): Promise<'posted' | 'queued'> {
  // If IndexedDB isn't available (e.g. some private modes) we just try once.
  const saved = await idbPut(post).then(
    () => true,
    () => false,
  )
  if (saved) upsertLocal(post)

  inFlight.add(post.id)
  try {
    await uploadPost(post)
    await forget(post, false)
    return 'posted'
  } catch (err) {
    if (saved && isTransientError(err)) {
      upsertLocal({ ...post, lastError: messageOf(err) })
      return 'queued'
    }
    await forget(post, true)
    throw err
  } finally {
    inFlight.delete(post.id)
  }
}

/** Load anything left over from earlier sessions. */
export async function loadQueue(): Promise<void> {
  try {
    const posts = await idbAll()
    setState({ posts: posts.sort((a, b) => a.createdAt.localeCompare(b.createdAt)) })
  } catch {
    // No IndexedDB: nothing could have been queued.
  }
}

/** Try every queued post (for this user) that hasn't been rejected. */
export async function flushQueue(userId: string): Promise<void> {
  if (state.uploading) return
  const todo = state.posts.filter(
    (p) => p.userId === userId && !p.failed && !inFlight.has(p.id),
  )
  if (todo.length === 0) return
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return

  setState({ uploading: true })
  try {
    for (const post of todo) {
      try {
        await uploadPost(post)
        await forget(post, false)
      } catch (err) {
        if (isTransientError(err)) {
          upsertLocal({ ...post, lastError: messageOf(err) })
          break // still offline; don't hammer the rest
        }
        const failed = { ...post, failed: true, lastError: messageOf(err) }
        upsertLocal(failed)
        await idbPut(failed).catch(() => {})
      }
    }
  } finally {
    setState({ uploading: false })
  }
}

/** Retry a post the server rejected (clears its failed flag first). */
export async function retryPost(id: string, userId: string): Promise<void> {
  const post = state.posts.find((p) => p.id === id)
  if (!post) return
  const cleared = { ...post, failed: false, lastError: undefined }
  upsertLocal(cleared)
  await idbPut(cleared).catch(() => {})
  await flushQueue(userId)
}

/** Give up on a queued post and clean up any photos that made it up. */
export async function discardPost(id: string): Promise<void> {
  const post = state.posts.find((p) => p.id === id)
  if (post) await forget(post, true)
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

/** Queued posts for this user, plus whether an upload is in progress. */
export function usePendingPosts(userId: string | undefined) {
  const snapshot = useSyncExternalStore(subscribe, () => state)
  return {
    posts: snapshot.posts.filter((p) => p.userId === userId),
    uploading: snapshot.uploading,
  }
}

/**
 * Keep the queue moving: load it on start, then retry when the connection
 * comes back, when the app returns to the foreground, and every 30 seconds
 * while something is waiting. Mount once, near the app root.
 */
export function useUploadQueue(userId: string | undefined) {
  const hasPending = useSyncExternalStore(subscribe, () =>
    state.posts.some((p) => p.userId === userId && !p.failed),
  )

  useEffect(() => {
    if (!userId) return
    const flush = () => void flushQueue(userId)
    void loadQueue().then(flush)

    const onVisible = () => {
      if (document.visibilityState === 'visible') flush()
    }
    window.addEventListener('online', flush)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', flush)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId])

  useEffect(() => {
    if (!userId || !hasPending) return
    const timer = setInterval(() => void flushQueue(userId), 30_000)
    return () => clearInterval(timer)
  }, [userId, hasPending])
}
