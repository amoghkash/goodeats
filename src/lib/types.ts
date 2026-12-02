export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const
export type MealType = (typeof MEAL_TYPES)[number]

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
}

export const MEAL_EMOJI: Record<MealType, string> = {
  breakfast: '🥐',
  lunch: '🥗',
  dinner: '🍽️',
  snack: '🍪',
}

export interface Profile {
  id: string
  display_name: string
}

export const MAX_PHOTOS = 10

export interface Entry {
  id: string
  user_id: string
  photo_paths: string[]
  caption: string | null
  meal_type: MealType
  created_at: string
}

/** An entry joined with its author's profile, as returned by the feed query. */
export interface EntryWithProfile extends Entry {
  profiles: Profile | null
}

/** Longest note you can leave (the DB allows up to 280 as a backstop). */
export const NOTE_MAX_LENGTH = 120

/** Notes disappear this long after they're posted. */
export const NOTE_TTL_MS = 24 * 60 * 60 * 1000

export interface Note {
  id: string
  sender_id: string
  recipient_id: string
  body: string
  created_at: string
  read_at: string | null
}

/**
 * The meal you're most likely logging right now, so the Add screen starts on
 * the right one: breakfast 4–11am, lunch 11am–4pm, dinner 4–10pm, and a snack
 * late at night.
 */
export function mealTypeForTime(date = new Date()): MealType {
  const h = date.getHours()
  if (h >= 4 && h < 11) return 'breakfast'
  if (h >= 11 && h < 16) return 'lunch'
  if (h >= 16 && h < 22) return 'dinner'
  return 'snack'
}

/** Longest comment you can leave (matches the DB check). */
export const COMMENT_MAX_LENGTH = 500

export interface Comment {
  id: string
  entry_id: string
  user_id: string
  body: string
  created_at: string
}

export interface CommentWithAuthor extends Comment {
  authorName: string
}
