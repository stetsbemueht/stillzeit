import { DateTime } from 'luxon'
import { z } from 'zod'
const at = z.int().positive(),
  side = z.enum(['L', 'R']),
  amount = z.int().min(0).max(9999)
const part = z.strictObject({ side, start: at, end: at.optional() })
const entry = z.strictObject({
  kind: z.literal('entry'),
  at,
  left: z.boolean().optional(),
  right: z.boolean().optional(),
  unknown: z.boolean().optional(),
  parts: z.array(part).min(1).optional(),
  live: z.boolean().optional(),
  ml: amount.nullable().optional(),
  milk: z.string().max(40).optional(),
  method: z.string().max(40).optional(),
  link: z.string().max(50).optional(),
  stool: z.string().max(4).optional(),
  wet: z.boolean().optional(),
  note: z.string().max(240).optional(),
  weight: z.int().positive().max(99999).optional(),
  pump: amount.optional(),
  pl: amount.optional(),
  pr: amount.optional(),
})
const prefs = z.strictObject({
  kind: z.literal('prefs'),
  zone: z.string().refine((v) => DateTime.now().setZone(v).isValid),
  anchor: at.optional(),
  birth: z.int().positive().max(99999).optional(),
  pump: z.boolean().optional(),
})
export type Entry = z.infer<typeof entry>
export type Prefs = z.infer<typeof prefs>
export type Side = 'L' | 'R'
export type Value = Entry | Prefs | null
export type Row = Entry & { id: string }
export const defaults: Prefs = { kind: 'prefs', zone: 'Europe/Berlin' }
export const nursing = (r: Entry) => !!(r.left || r.right || r.unknown || r.parts)
export const diaper = (r: Entry) => !!(r.wet || r.stool)
export const pumped = (r: Entry) => r.pump ?? (r.pl ?? 0) + (r.pr ?? 0)
export const sides = (r: Entry) => ({
  L: r.left || r.parts?.some((p) => p.side === 'L'),
  R: r.right || r.parts?.some((p) => p.side === 'R'),
})
export function validate(v: unknown): Value {
  const r = z.union([entry, prefs, z.null()]).safeParse(v)
  if (!r.success) throw Error('Eingaben, Uhrzeiten und Mengen prüfen.')
  const e = r.data
  if (e?.kind === 'entry') {
    if (
      !nursing(e) &&
      !diaper(e) &&
      e.ml === undefined &&
      !e.weight &&
      e.pump === undefined &&
      e.pl === undefined &&
      e.pr === undefined &&
      !e.note?.trim()
    )
      throw Error('Bitte etwas eintragen.')
    if (
      (e.unknown && (e.left || e.right || e.parts)) ||
      (e.live && !e.parts) ||
      (e.pump !== undefined && (e.pl !== undefined || e.pr !== undefined))
    )
      throw Error('Auswahl prüfen.')
    if (
      e.parts &&
      (e.parts[0].start !== e.at ||
        e.parts.some(
          (p, i, a) =>
            (p.end !== undefined ? p.end < p.start : !e.live || i < a.length - 1) ||
            (i > 0 && p.start < a[i - 1].end!),
        ))
    )
      throw Error('Abschnitte müssen zeitlich aufeinander folgen.')
  }
  return e
}
export const automaticMinutes = 10
export const automaticDuration = automaticMinutes * 60000

// Nur tatsächlich getrunkene Zeit verbraucht das Zeitbudget. Der Zeitpunkt
// des nächsten App-Aufrufs entscheidet niemals über die gespeicherte Dauer.
export function finishIfDue(entry: Entry, now: number): Entry | undefined {
  if (!entry.live || !entry.parts) return
  let remaining = automaticDuration
  for (const [index, part] of entry.parts.entries()) {
    const elapsed = Math.max(0, Math.min(now, part.end ?? now) - part.start)
    if (elapsed >= remaining) {
      return {
        ...entry,
        live: false,
        parts: [...entry.parts.slice(0, index), { ...part, end: part.start + remaining }],
      }
    }
    remaining -= elapsed
  }
}

export function timer(r: Entry, action: 'switch' | 'pause' | 'resume' | 'finish', now: number): Entry {
  const e = structuredClone(r),
    p = e.parts!.at(-1)!
  if (!e.live || now < (p.end ?? p.start)) throw Error('Zeit prüfen.')
  if (action === 'resume' && p.end) e.parts!.push({ side: p.side, start: now })
  else if (action === 'finish') {
    p.end ??= now
    e.live = false
  } else if (!p.end && action !== 'resume') {
    p.end = now
    if (action === 'switch') e.parts!.push({ start: now, side: p.side === 'L' ? 'R' : 'L' })
  }
  return e
}
export const dt = (t: number, z: string) => DateTime.fromMillis(t, { zone: z, locale: 'de' })
export const fmt = (t: number, z: string, f = 'HH:mm') => dt(t, z).toFormat(f)
export const iso = (t: number, z: string) => fmt(t, z, "yyyy-MM-dd'T'HH:mm:ss")
export function parse(s: string, z: string, old?: number) {
  if (old && iso(old, z) === s) return old
  const d = DateTime.fromISO(s, { zone: z })
  if (!d.isValid || iso(+d, z).slice(0, 16) !== s.slice(0, 16))
    throw Error('Diese Ortszeit ist ungültig.')
  return +d
}
export type Mode = 'Letzte 7 Tage' | 'Bogen' | 'Kalendertag' | 'Letzte 24 Stunden'
export const day = 86400000
export function period(now: number, p: Prefs, mode: Mode, offset = 0) {
  if (mode === 'Letzte 7 Tage') {
    const last = dt(now, p.zone).startOf('day').plus({ weeks: offset })
    return { start: +last.minus({ days: 6 }), end: +last.plus({ days: 1 }), title: mode }
  }
  if (mode === 'Letzte 24 Stunden')
    return { start: now + (offset - 1) * day, end: now + offset * day, title: mode }
  if (mode === 'Bogen' && p.anchor) {
    const i = Math.floor((now - p.anchor) / day) + offset,
      start = p.anchor + i * day
    return { start, end: start + day, title: i + 1 + '. 24-Stunden-Bogen' }
  }
  const d = dt(now, p.zone).startOf('day').plus({ days: offset })
  return { start: +d, end: +d.plus({ days: 1 }), title: 'Kalendertag' }
}
export function totals(rows: Entry[], start: number, end: number, now = Date.now()) {
  const s = {
    L: 0,
    R: 0,
    feed: 0,
    supp: 0,
    ml: 0,
    missing: false,
    stool: 0,
    wet: 0,
    diapers: 0,
    pump: 0,
    weight: undefined as Entry | undefined,
  }
  for (const r of rows) {
    for (const a of r.parts ?? [])
      s[a.side] += Math.max(0, Math.min(end, a.end ?? now) - Math.max(start, a.start))
    if (r.at < start || r.at >= end) continue
    if (nursing(r)) s.feed++
    if (r.ml !== undefined) {
      s.supp++
      s.ml += r.ml ?? 0
      s.missing ||= r.ml === null
    }
    if (diaper(r)) s.diapers++
    if (r.wet) s.wet++
    if (r.stool) s.stool++
    if (r.weight && r.at >= (s.weight?.at ?? 0)) s.weight = r
    s.pump += pumped(r)
  }
  return s
}
export const duration = (ms: number) =>
  [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60]
    .map((x) => String(Math.max(0, x)).padStart(2, '0'))
    .join(':')
export const minutes = (ms: number) => +(ms / 60000).toFixed(1)
export function lastSide(e: Entry) {
  const s = e.parts?.at(-1)?.side ?? (e.left && !e.right ? 'L' : e.right && !e.left ? 'R' : null)
  return s
    ? 'Zuletzt ' + (s === 'L' ? 'links' : 'rechts')
    : e.unknown
      ? 'Seite unbekannt'
      : 'Beidseitig, letzte Seite offen'
}
