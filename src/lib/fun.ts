/** Small bits of personality shared across screens. */

/** A greeting for the time of day, e.g. "Good evening, Amogh 🌙". */
export function greeting(name: string | undefined, date = new Date()): string {
  const h = date.getHours()
  const who = name ? `, ${name}` : ''
  if (h >= 4 && h < 12) return `Good morning${who} ☀️`
  if (h >= 12 && h < 17) return `Good afternoon${who} 🌤️`
  if (h >= 17 && h < 22) return `Good evening${who} 🌙`
  return `Midnight snack${name ? `, ${name}` : ''}? 🦉`
}

/** A tiny, stable tilt (−6°…6°) per post so stickers look hand-placed. */
export function tiltFor(id: string): string {
  let hash = 0
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) | 0
  const deg = (Math.abs(hash) % 13) - 6
  return `${deg === 0 ? -3 : deg}deg`
}

/** A shout-out when a streak hits a milestone, or null. */
export function streakMilestone(days: number): string | null {
  if (days >= 365) return 'A whole year! 🏆'
  if (days >= 100) return 'Triple digits 💯'
  if (days >= 30) return 'A month strong 🗓️'
  if (days >= 14) return 'Two weeks 🙌'
  if (days >= 7) return 'One full week ✨'
  return null
}

export const POSTED_QUIPS = [
  'Chef’s kiss 🤌',
  'Logged and loved 💖',
  'Another one for the books 📖',
  'Looks delicious 😋',
  'Yum, noted 📝',
  'Food diary, updated ✅',
]

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}
