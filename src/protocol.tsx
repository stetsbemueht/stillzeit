import { Fragment, useState } from 'react'
import { ChevronLeft, ChevronRight, Printer, Plus, Scale, Timer, Pause } from 'lucide-react'
import {
  automaticDuration,
  automaticMinutes,
  day,
  duration,
  fmt,
  minutes,
  parse,
  period,
  sides,
  totals,
  type Row,
  type Mode,
  type Prefs,
} from './domain'
import { Sheet, type Form } from './editor'
import { printLocal } from './access'

function cells(r: Row) {
  const s = sides(r)
  return [
    r.unknown ? '?' : s.L ? '×' : '',
    s.R ? '×' : '',
    r.ml === null ? '?' : (r.ml ?? ''),
    r.stool,
    r.wet ? '✓' : '',
  ]
}
function timerStatus(r: Row) {
  const part = r.parts!.at(-1)!
  return (part.end ? 'Pausiert' : 'Läuft') + ' · ' + (part.side === 'L' ? 'Links' : 'Rechts')
}
function LiveTimer({ row, elapsed, open }: { row: Row; elapsed: number; open: () => void }) {
  const paused = !!row.parts!.at(-1)!.end
  return (
    <button
      className="protocol-timer"
      onClick={open}
      aria-label={`Zum Stilltimer, ${timerStatus(row)}, ${duration(elapsed)} aktiv`}
    >
      {paused ? <Pause size={21} /> : <Timer size={21} />}
      <span>
        {timerStatus(row)}
        <small>Auto-Stopp bei {automaticMinutes} Min.</small>
      </span>
      <strong>{duration(elapsed)}</strong>
      <ChevronRight size={18} />
      <progress
        aria-label="Aktive Stillzeit bis zum automatischen Speichern"
        max={automaticDuration}
        value={elapsed}
      />
    </button>
  )
}
function summary(s: ReturnType<typeof totals>, z: string, paper = false) {
  return (
    <>
      Stillen {s.feed} · L {minutes(s.L)} / R {minutes(s.R)} Min. · Zufütterung {s.supp}× ({s.ml} ml
      {s.missing ? ' + unbekannt' : ''}) · Stuhl {s.stool} · Urin {s.wet} · Windeln {s.diapers}
      {s.pump > 0 && <> · Abgepumpt {s.pump} ml</>}
      <br />
      Gewicht{' '}
      {s.weight
        ? s.weight.weight + ' g · ' + fmt(s.weight.at, z, 'dd.MM. HH:mm')
        : paper
          ? '_____ g · ___ Uhr'
          : 'nicht erfasst'}
    </>
  )
}
type Period = ReturnType<typeof period>
const range = (t: Period, z: string) =>
  fmt(t.start, z, 'dd.MM.yy HH:mm') + ' – ' + fmt(t.end, z, 'dd.MM.yy HH:mm')
function heading(p: Prefs) {
  const weight = (p.birth ?? '____') + ' g'
  return p.anchor
    ? 'Bezug ' + fmt(p.anchor, p.zone, 'dd.MM.yy HH:mm') + ' · Geburt ' + weight
    : 'Geburtsgewicht ' + weight
}
const subset = (rows: Row[], t: Period) => rows.filter((r) => r.at >= t.start && r.at < t.end)
const legend = '? = Seite oder ml unbekannt'
function Paper({
  times,
  p,
  rows,
  notes,
  now,
}: {
  times: Period[]
  p: Prefs
  rows: Row[]
  notes: boolean
  now: number
}) {
  const z = p.zone
  const groups = times.map((t, i) => {
    const items = subset(rows, t),
      weights = items.some((r) => r.weight),
      n = Math.max(1, Math.ceil(items.length / 15))
    return Array.from({ length: n }, (_, k) => (
      <section key={i + '-' + k}>
        <strong>
          {t.title} · {k ? 'Fortsetzung ' : ''}
          {k + 1}/{n}
        </strong>
        <div>{range(t, z)}</div>
        <div>{heading(p)}</div>
        <table>
          <thead>
            <tr>
              {['Nr.', 'Datum / Zeit', 'L', 'R', 'ml', 'Stuhl', 'Urin'].map((x) => (
                <th key={x}>{x}</th>
              ))}
              {weights && <th>Gewicht</th>}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 15 }, (_, j) => {
              const pos = k * 15 + j,
                r = items[pos]
              return (
                <tr key={j}>
                  <td>{pos + 1}</td>
                  <td>
                    {r && fmt(r.at, z, 'dd.MM. HH:mm')}
                    {r?.live && (
                      <strong>
                        {' '}
                        · {r.parts!.at(-1)!.end ? 'Pause' : 'läuft'} {r.parts!.at(-1)!.side}
                      </strong>
                    )}
                  </td>
                  {(r ? cells(r) : Array(5).fill('')).map((x, l) => (
                    <td key={l}>{x}</td>
                  ))}
                  {weights && <td>{r?.weight && r.weight + ' g'}</td>}
                </tr>
              )
            })}
          </tbody>
        </table>
        {k === n - 1 ? (
          <div>{summary(totals(rows, t.start, t.end, now), z, true)}</div>
        ) : (
          <div>Fortsetzung folgt · Summen auf Teil {n}</div>
        )}
        <small>
          {legend} · {z}
        </small>
      </section>
    ))
  })
  const sheets = [...groups.map((g) => g[0]), ...groups.flatMap((g) => g.slice(1))]
  const perPage = times.length === 1 ? 1 : 4
  return (
    <div className="paper">
      {sheets.map((_, i) =>
        i % perPage ? null : (
          <article key={i} className={times.length === 1 ? 'single' : ''}>
            {sheets.slice(i, i + perPage)}
          </article>
        ),
      )}
      {notes &&
        times.flatMap((t) =>
          subset(rows, t).map(
            (r, i) =>
              r.note && (
                <p key={r.id}>
                  {range(t, z)} · Nr. {i + 1} · {r.note}
                </p>
              ),
          ),
        )}
    </div>
  )
}
export function Protocol({
  rows,
  p,
  now,
  show,
  openTimer,
}: {
  rows: Row[]
  p: Prefs
  now: number
  show: (f: Form) => void
  openTimer: () => void
}) {
  const z = p.zone,
    [mode, M] = useState<Mode>('Kalendertag'),
    [at, A] = useState<number>(),
    [offset, O] = useState(0),
    [print, P] = useState(false),
    [count, C] = useState(4),
    [notes, N] = useState(false)
  const time = (i: number) => period(at ?? now, p, mode, offset + i)
  const t = time(0),
    items = subset(rows, t),
    sum = totals(rows, t.start, t.end, now)
  const weekly = mode === 'Letzte 7 Tage'
  const live = rows.find((r) => r.live)
  const active = live && totals([live], 0, Infinity, now)
  const elapsed = active ? Math.min(active.L + active.R, automaticDuration) : 0
  const latest = items.findLast((r) => r.weight)
  const previous = latest && rows.findLast((r) => r.weight && r.at < latest.at)
  const change = latest?.weight && previous?.weight ? latest.weight - previous.weight : undefined
  const lastDay = t.end - 1
  const current = now >= t.start && now < t.end
  const initial = current ? undefined : weekly ? period(lastDay, p, 'Kalendertag').start : t.start
  const printTime = (i: number) => (weekly ? period(lastDay, p, 'Kalendertag', i + 1 - count) : time(i))
  const pick = (
    <>
      <select
        aria-label="Zeitraum"
        value={mode}
        onChange={(e) => {
          const next = e.target.value as Mode
          if (weekly && !current) A(period(lastDay, p, 'Kalendertag').start)
          M(next)
          if (next !== 'Letzte 7 Tage' && count === 7) C(4)
          O(0)
        }}
      >
        <option>Kalendertag</option>
        <option>Letzte 7 Tage</option>
        <option>Letzte 24 Stunden</option>
        {p.anchor && <option>Bogen</option>}
      </select>
      <input
        aria-label={weekly ? 'Enddatum wählen' : 'Datum wählen'}
        type="date"
        value={fmt(weekly ? lastDay : t.start, z, 'yyyy-MM-dd')}
        onChange={(e) => {
          if (e.target.value) {
            A(
              parse(e.target.value + 'T' + fmt(t.start, z, 'HH:mm:ss'), z) +
                (mode === 'Letzte 24 Stunden' ? day : mode === 'Bogen' ? day / 2 : 0),
            )
            O(0)
          }
        }}
      />
    </>
  )
  return (
    <>
      <div className="between">
        <button aria-label="Zurückblättern" onClick={() => O(offset - 1)}>
          <ChevronLeft />
        </button>
        <div className="center">
          <h2>{weekly && !current ? '7 Tage' : t.title}</h2>
          <small>
            {weekly ? fmt(t.start, z, 'dd.MM.yyyy') + ' – ' + fmt(lastDay, z, 'dd.MM.yyyy') : range(t, z)}
          </small>
        </div>
        <button aria-label="Weiterblättern" onClick={() => O(offset + 1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="two period-picker">{pick}</div>
      <div className="between protocol-actions">
        <button
          className="link"
          onClick={() => {
            A(undefined)
            O(0)
          }}
        >
          Aktuell
        </button>
        <button className="primary" onClick={() => show({ mode: 'Eintrag', at: initial })}>
          <Plus size={19} />
          Eintrag ergänzen
        </button>
        <button aria-label="Druckansicht" onClick={() => P(true)}>
          <Printer />
        </button>
      </div>
      {live && <LiveTimer row={live} elapsed={elapsed} open={openTimer} />}
      <div className="stats">
        <div>
          <b>{sum.feed}×</b>Stillen
        </div>
        <div>
          <b>
            {sum.ml} ml{sum.missing ? '*' : ''}
          </b>
          Zugefüttert
        </div>
        <div>
          <b>{sum.diapers}</b>Windeln
        </div>
      </div>
      {latest && (
        <button className="latest-weight" onClick={() => show({ mode: 'Korrigieren', row: latest })}>
          <Scale size={22} />
          <span>
            Gewicht · {fmt(latest.at, z, 'dd.MM. HH:mm')}
            {change !== undefined && (
              <small>
                {change > 0 ? '+' : ''}
                {change} g zur vorigen Messung
              </small>
            )}
          </span>
          <strong>{latest.weight} g</strong>
          <ChevronRight size={18} />
        </button>
      )}
      {(p.anchor || p.birth) && <p>{heading(p)}</p>}
      <div className="card">
        <div className="line titles">
          {['Zeit', 'L', 'R', 'ml', 'Stuhl', 'Urin'].map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
        {!items.length && <p className="center">Noch keine Einträge</p>}
        {items.map((r, i) => (
          <Fragment key={r.id}>
            {(!i || fmt(r.at, z, 'dd.MM.') !== fmt(items[i - 1].at, z, 'dd.MM.')) && (
              <div className="date">{fmt(r.at, z, 'cccc · d. MMMM')}</div>
            )}
            <button
              className="line"
              aria-label={[
                fmt(r.at, z, 'dd.MM. HH:mm'),
                r.live && timerStatus(r) + ', ' + duration(elapsed) + ' aktiv',
                ...cells(r).map((v, j) =>
                  v !== undefined && v !== ''
                    ? ['Links', 'Rechts', 'ml', 'Stuhl', 'Urin'][j] + ' ' + (v === '?' ? 'unbekannt' : v)
                    : '',
                ),
                r.weight && r.weight + ' Gramm',
                r.note,
              ]
                .filter(Boolean)
                .join(', ')}
              onClick={() => show({ mode: 'Korrigieren', row: r })}
            >
              <span>{fmt(r.at, z)}</span>
              {(!r.weight || cells(r).some((v) => v !== undefined && v !== '')) &&
                cells(r).map((v, j) => <span key={j}>{v}</span>)}
              {r.weight && (
                <strong className="weight-reading">
                  <Scale size={17} /> Gewicht <b>{r.weight} g</b>
                </strong>
              )}
              {r.live && (
                <small className="live-status">
                  {timerStatus(r)} · {duration(elapsed)} aktiv
                </small>
              )}
              {(r.pump !== undefined || r.pl !== undefined || r.pr !== undefined || r.note || r.link) && (
                <small>
                  {r.pump !== undefined || r.pl !== undefined || r.pr !== undefined ? 'Abpumpen ' : ''}
                  {r.link ? 'Verknüpft ' : ''}
                  {r.note}
                </small>
              )}
            </button>
          </Fragment>
        ))}
      </div>
      <p>{summary(sum, z)}</p>
      <small>
        {legend} · {z}
        {sum.missing ? ' · * Summe unvollständig' : ''}
      </small>
      <button className="link" onClick={() => show({ mode: 'Wiegen', at: initial })}>
        + Gewicht ergänzen
      </button>
      {print && (
        <Sheet title="Drucken / PDF" close={() => P(false)}>
          <p>Erster Bogen · {range(printTime(0), z)}</p>
          {pick}
          <select aria-label="Anzahl Bögen" value={count} onChange={(e) => C(+e.target.value)}>
            <option value="4">Vier Bögen · 2 × 2</option>
            <option value="1">Ein Bogen · groß</option>
            {weekly && <option value="7">Ganze Woche · sieben Tagesbögen</option>}
          </select>
          <label>
            <input type="checkbox" checked={notes} onChange={() => N(!notes)} /> Notizen als Anhang
          </label>
          <button className="primary" onClick={printLocal}>
            Lokal drucken
          </button>
        </Sheet>
      )}
      {print && (
        <Paper
          times={Array.from({ length: count }, (_, i) => printTime(i))}
          p={p}
          rows={rows}
          now={now}
          notes={notes}
        />
      )}
    </>
  )
}
