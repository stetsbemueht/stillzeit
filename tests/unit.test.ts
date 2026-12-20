import { describe, it, expect } from 'vitest'
import {
  timer,
  totals,
  period,
  parse,
  defaults,
  day,
  lastSide,
  finishIfDue,
  type Entry,
} from '../src/domain'
import { recoveryCode, generate, seal, open, recover, transfer } from '../src/crypto'
import { random } from '../src/wire'
import { configured } from '../worker'
const base = { kind: 'entry', at: 1 } as const
describe('Bogen', () => {
  it('zählt gemeinsam und getrennt', () => {
    const rows = [
      { ...base, left: true, right: true, ml: 20, stool: 'M', wet: true },
      { ...base, wet: true },
      { ...base, right: true },
      { ...base, pump: 50 },
    ]
    expect(totals(rows, 0, 10)).toMatchObject({
      feed: 2,
      supp: 1,
      ml: 20,
      wet: 2,
      diapers: 2,
      stool: 1,
      missing: false,
      pump: 50,
    })
    expect(
      totals(
        [
          { ...base, ml: null },
          { ...base, ml: 0 },
        ],
        0,
        10,
      ),
    ).toMatchObject({ supp: 2, missing: true, ml: 0 })
  })
  it('begrenzt nur laufende Timer und speichert auch beim verspäteten Aufwachen exakt zehn Minuten', () => {
    const r: Entry = { ...base, live: true, parts: [{ start: 1, side: 'L' }], note: 'Test' }
    expect(finishIfDue(r, 600000)).toBeUndefined()
    const finished = finishIfDue(r, 600001)!
    expect(finished.parts).toEqual([{ start: 1, side: 'L', end: 600001 }])
    expect(finished.live).toBe(false)
    expect(finished.note).toBe('Test')
    expect(finishIfDue(r, day)).toEqual(finished)
    expect(finishIfDue(finished, day)).toBeUndefined()
    expect(finishIfDue(timer(r, 'finish', 300001), day)).toBeUndefined()
    expect(r.parts?.[0].end).toBeUndefined()
  })
  it('rechnet Wechsel mit und lässt Pausen aus', () => {
    const at = Date.UTC(2026, 1, 1, 1, 0)
    const t = (m: number) => at + m * 60000
    let r: Entry = { kind: 'entry', at, live: true, parts: [{ start: at, side: 'L' }] }
    r = timer(r, 'switch', t(4))
    r = timer(r, 'pause', t(6))
    expect(finishIfDue(r, t(100))).toBeUndefined()
    r = timer(r, 'resume', t(12))
    expect(finishIfDue(r, t(16) - 1)).toBeUndefined()
    const complete = finishIfDue(r, t(20))!
    expect(complete.parts?.at(-1)?.end).toBe(t(16))
    expect(totals([complete], 0, Infinity)).toMatchObject({ feed: 1, L: 240000, R: 360000 })
  })
  it('erhält ältere, bereits abgeschlossene Mahlzeiten von 01:30 bis 01:52', () => {
    const at = Date.UTC(2026, 1, 1, 0, 30),
      t = (m: number) => at + m * 60000
    let r: Entry = { kind: 'entry', at, parts: [{ side: 'L', start: at }], live: true }
    r = timer(r, 'switch', t(12))
    r = timer(r, 'pause', t(16))
    expect(timer(r, 'finish', t(18)).parts?.at(-1)?.end).toBe(t(16))
    r = timer(r, 'resume', t(19))
    r = timer(r, 'finish', t(22))
    expect(totals([r], 0, Infinity)).toMatchObject({ feed: 1, L: 720000, R: 420000 })
    expect(lastSide(r)).toBe('Zuletzt rechts')
    expect(finishIfDue(r, t(100))).toBeUndefined()
  })
  it('halb offen und anteilig', () => {
    const anchor = parse('2026-04-01T07:30', defaults.zone),
      p = { ...defaults, anchor },
      t = anchor + day
    expect(period(t - 60000, p, 'Bogen').start).toBe(anchor)
    expect(period(t, p, 'Bogen').start).toBe(t)
    const r: Entry = {
      kind: 'entry',
      at: t - 300000,
      parts: [{ side: 'L', start: t - 300000, end: t + 300000 }],
    }
    expect(totals([r], anchor, t)).toMatchObject({ feed: 1, L: 300000 })
    expect(totals([r], t, t + day)).toMatchObject({ feed: 0, L: 300000 })
  })
  it('fasst heute und sechs Vortage zusammen und blättert wochenweise', () => {
    const now = parse('2027-01-03T08:30', defaults.zone)
    const prefs = { ...defaults, anchor: now - 2 * day }
    const week = period(now, prefs, 'Letzte 7 Tage')
    expect(week.start).toBe(parse('2026-12-28T00:00', prefs.zone))
    expect(week.end).toBe(parse('2027-01-04T00:00', prefs.zone))
    expect(period(now, prefs, 'Letzte 7 Tage', -1).end).toBe(week.start)
    expect(period(now, prefs, 'Letzte 7 Tage', 1).start).toBe(week.end)
    const entries = [week.start - 1, week.start, now, week.end].map((at) => ({
      ...base,
      at,
      left: true,
      ml: 15,
    }))
    expect(totals(entries, week.start, week.end, now)).toMatchObject({ feed: 2, ml: 30 })
  })
  it.each([
    ['03-29', 23],
    ['10-25', 25],
  ] as const)('Zeitwechsel %s', (date, h) => {
    const anchor = parse('2026-' + date + 'T00:00', defaults.zone)
    expect(period(anchor, defaults, 'Kalendertag').end - anchor).toBe(h * 3600000)
    expect(period(anchor, { ...defaults, anchor }, 'Bogen').end - anchor).toBe(day)
    const week = period(anchor, defaults, 'Letzte 7 Tage')
    expect(week.end - week.start).toBe(6 * day + h * 3600000)
  })
})
it('authentifiziert Inhalte und Kontext', async () => {
  const code = await recoveryCode(),
    { key, meta: m } = await generate(code),
    id = random(),
    rev = random()
  expect(await recover(code, m)).toBe(key)
  await expect(recover(await recoveryCode(), m)).rejects.toThrow()
  const b = await seal(key, m, 'record', id, rev, base)
  expect(await open(key, m, 'record', id, rev, b)).toEqual(base)
  for (const args of [
    [m, 'record', random(), rev, b],
    [m, 'record', id, random(), b],
    [{ ...m, gen: 2 }, 'record', id, rev, b],
    [m, 'record', id, rev, { ...b, data: random() }],
    [m, 'transfer', id, rev, b],
  ] as const) {
    const [a, c, d, e, f] = args
    await expect(open(key, a, c, d, e, f)).rejects.toThrow()
  }
  expect(() => transfer('BAD', m, 'A')).toThrow()
  expect(() => transfer(['SZ1', m.pid, 1, 'A', id, key].join('.'), m, 'B')).toThrow()
})
it('sperrt falsche Konfiguration', () => {
  expect(configured({} as any)).toBe(false)
  expect(configured({ DB: {}, RP: 'localhost', ORIGIN: 'https://test', DAYS: '30' } as any)).toBe(false)
})
