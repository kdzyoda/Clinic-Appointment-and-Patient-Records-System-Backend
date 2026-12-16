// Date, time-slot and formatting helpers shared by the store and components
export const SLOT_TIMES: string[] = [
  '8:00 AM', '9:00 AM', '10:00 AM', '10:30 AM', '11:30 AM', '1:00 PM',
  '2:30 PM', '3:30 PM', '4:00 PM', '5:00 PM', '6:00 PM', '6:30 PM'
]

export function toMinutes(label: string): number {
  const m = /^(\d{1,2}):(\d{2})\s?(AM|PM)$/i.exec(label.trim())
  if (!m) return 0
  let h = parseInt(m[1], 10) % 12
  if (m[3].toUpperCase() === 'PM') h += 12
  return h * 60 + parseInt(m[2], 10)
}

export function toISO(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function fromISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(iso: string, n: number): string {
  const d = fromISO(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** Adds opening days (the clinic is closed on Sundays). */
export function addOpenDays(iso: string, n: number): string {
  let d = iso
  let count = 0
  while (count < n) {
    d = addDays(d, 1)
    if (fromISO(d).getDay() !== 0) count++
  }
  return d
}

/** "Today" for the clinic: the real date, or Monday when run on a closed Sunday. */
export function clinicToday(): string {
  const d = new Date()
  while (d.getDay() === 0) d.setDate(d.getDate() + 1)
  return toISO(d)
}

export const formatShort = (iso: string) =>
  fromISO(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
export const formatLong = (iso: string) =>
  fromISO(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
export const formatHeader = (iso: string) =>
  fromISO(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

export function initialsOf(name: string): string {
  return name.replace(/^Dr\.\s*/i, '').split(/\s+/).filter(Boolean).slice(0, 2)
    .map((w) => w[0].toUpperCase()).join('')
}

export const formatDay = (iso: string) =>
  fromISO(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
