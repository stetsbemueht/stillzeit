import { useState, useRef, useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Book } from './store'
import { dt, fmt, iso, parse, nursing, type Entry, type Row, type Prefs } from './domain'
import { random } from './wire'
import type { Run } from './access'

export function Sheet({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <button aria-label="Schließen" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  )
}
function Time({
  value,
  set,
  z,
  label = 'Zeitpunkt',
}: {
  value: number
  set: (n: number) => void
  z: string
  label?: string
}) {
  const offsets = dt(value, z).getPossibleOffsets()
  return (
    <>
      <label>
        {label}
        <input
          type="datetime-local"
          step="1"
          value={iso(value, z)}
          onChange={(e) => {
            try {
              set(parse(e.target.value, z, value))
            } catch {
              alert('Diese Ortszeit ist ungültig.')
            }
          }}
        />
      </label>
      {offsets.length > 1 && (
        <label>
          Zeitumstellung
          <select value={value} onChange={(e) => set(+e.target.value)}>
            {offsets.map((t) => (
              <option value={+t} key={+t}>
                UTC {t.toFormat('ZZ')}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  )
}
export function Num({
  title,
  n,
  set,
  max = 9999,
}: {
  title: string
  n?: number | null
  set: (v?: number) => void
  max?: number
}) {
  return (
    <label>
      {title}
      <input
        type="number"
        inputMode="numeric"
        min="0"
        max={max}
        value={n ?? ''}
        onChange={(e) => set(e.target.value === '' ? undefined : +e.target.value)}
      />
    </label>
  )
}
export type Form = { mode: string; at?: number; row?: Row }
export type Change = ReturnType<Book['edit']>
export type Commit = (edits: Change[], undo?: string) => Promise<void>
export function Editor({
  b,
  form,
  commit,
  run,
  close,
}: {
  b: Book
  form: Form
  commit: Commit
  run: Run
  close: () => void
}) {
  const { mode, row } = form,
    z = b.settings.zone
  const [id] = useState(() => row?.id ?? random()),
    [base] = useState(() => b.rev(id))
  const [r, S] = useState<Entry>(() => {
    if (row) {
      const { id: _id, ...v } = row
      void _id
      return v
    }
    return { kind: 'entry', at: form.at ?? Date.now() }
  })
  const [reference, setReference] = useState(row?.at ?? form.at)
  const anchor = reference ?? Date.now()
  const patch = (p: Partial<Entry>) => S({ ...r, ...p })
  function time(at: number) {
    patch({ at, parts: r.parts?.map((p, i) => (i ? p : { ...p, start: at })) })
  }
  function save(v: Entry | null) {
    run(async () => {
      await commit([{ id, value: v, base }], v ? undefined : 'Gelöscht')
      close()
    })
  }
  function part(i: number, p: Partial<NonNullable<Entry['parts']>[number]>) {
    const a = r.parts!.map((x, j) => (i === j ? { ...x, ...p } : x))
    patch({ parts: a, at: a[0].start })
  }
  const pump = mode === 'Abpumpen' || [r.pl, r.pr, r.pump].some((x) => x !== undefined)
  const weight = mode === 'Wiegen' || r.weight !== undefined
  const combo = !pump && !weight && mode !== 'Zufüttern'
  const feed = (
    <>
      <h3>Zufütterung</h3>
      <Num title="Getrunken (ml)" n={r.ml} set={(ml) => patch({ ml })} />
      <label>
        <input
          type="checkbox"
          checked={r.ml === null}
          onChange={(e) => patch({ ml: e.target.checked ? null : undefined })}
        />{' '}
        Menge unbekannt
      </label>
      {r.ml !== undefined && (
        <>
          <div className="two">
            {(['milk', 'method'] as const).map((k) => (
              <label key={k}>
                {k === 'milk' ? 'Art' : 'Methode'}
                <select value={r[k] ?? ''} onChange={(e) => patch({ [k]: e.target.value })}>
                  <option value="">Offen</option>
                  {(k === 'milk'
                    ? ['Muttermilch', 'Pre', 'Sonstiges']
                    : ['Flasche', 'Becher', 'Spritze', 'Sonstiges']
                  ).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {!nursing(r) && (
            <label>
              Mit Mahlzeit verbinden
              <select value={r.link ?? ''} onChange={(e) => patch({ link: e.target.value })}>
                <option value="">Keine</option>
                {b.rows
                  .filter((x) => nursing(x) && !x.live && x.id !== id && x.at <= r.at)
                  .reverse()
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {fmt(x.at, z, 'dd.MM. HH:mm')}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </>
      )}
    </>
  )
  return (
    <Sheet title={mode} close={close}>
      {mode === 'Windel' ? (
        <>
          {['Nass', 'Stuhl', 'Beides'].map((s, i) => (
            <button
              key={s}
              className="primary"
              onClick={() => save({ ...r, wet: i !== 1, stool: i ? '✓' : undefined })}
            >
              {s}
            </button>
          ))}
        </>
      ) : (
        <>
          <Time
            z={z}
            value={r.at}
            label={r.parts ? 'Beginn des Stillens' : 'Zeitpunkt'}
            set={(at) => {
              if (!row) setReference(at)
              time(at)
            }}
          />
          <div className="time-shortcuts" role="group" aria-label="Zeit auswählen">
            {[0, 5, 10].map((n) => {
              const target = anchor - n * 60000
              const label =
                reference === undefined
                  ? n
                    ? 'Vor ' + n + ' Min.'
                    : 'Jetzt'
                  : n
                    ? '−' + n + ' Min.'
                    : row
                      ? 'Original'
                      : 'Gewählt'
              const differentDay = fmt(target, z, 'yyyyMMdd') !== fmt(anchor, z, 'yyyyMMdd')
              return (
                <button
                  key={n}
                  aria-pressed={Math.floor(r.at / 60000) === Math.floor(target / 60000)}
                  onClick={() => time((reference ?? Date.now()) - n * 60000)}
                >
                  <span>{label}</span>
                  <strong>{fmt(target, z)}</strong>
                  {differentDay && <span>{fmt(target, z, 'dd.MM.')}</span>}
                </button>
              )
            })}
          </div>
          {r.parts && (
            <small>Der Beginn ändert die aktive Dauer. Spätere Abschnitte bleiben gleich.</small>
          )}
          {weight ? (
            <Num title="Gewicht (g)" max={99999} n={r.weight} set={(weight) => patch({ weight })} />
          ) : pump ? (
            <>
              <Num
                title="Insgesamt (ml)"
                n={r.pump}
                set={(pump) => patch({ pump, pl: undefined, pr: undefined })}
              />
              <div className="two">
                <Num title="Links (ml)" n={r.pl} set={(pl) => patch({ pl, pump: undefined })} />
                <Num title="Rechts (ml)" n={r.pr} set={(pr) => patch({ pr, pump: undefined })} />
              </div>
            </>
          ) : (
            <>
              {combo && (
                <>
                  <h3>Stillen</h3>
                  {r.parts ? (
                    r.parts.map((a, i) => (
                      <section className="part" key={i}>
                        <button onClick={() => part(i, { side: a.side === 'L' ? 'R' : 'L' })}>
                          {i + 1}. {a.side === 'L' ? 'Links' : 'Rechts'} ⇄
                        </button>
                        {!!i && (
                          <Time
                            z={z}
                            label="Beginn"
                            value={a.start}
                            set={(start) => part(i, { start })}
                          />
                        )}
                        {a.end ? (
                          <Time z={z} label="Ende" value={a.end} set={(end) => part(i, { end })} />
                        ) : (
                          <button onClick={() => part(i, { end: Date.now() })}>
                            Abschnitt jetzt abschließen
                          </button>
                        )}
                      </section>
                    ))
                  ) : (
                    <>
                      <div className="two">
                        <button
                          aria-pressed={!!r.left}
                          onClick={() => patch({ left: !r.left, unknown: false })}
                        >
                          Links
                        </button>
                        <button
                          aria-pressed={!!r.right}
                          onClick={() => patch({ right: !r.right, unknown: false })}
                        >
                          Rechts
                        </button>
                      </div>
                      <label>
                        <input
                          type="checkbox"
                          checked={!!r.unknown}
                          onChange={() => patch({ unknown: !r.unknown, left: false, right: false })}
                        />{' '}
                        Stillen · Seite unbekannt
                      </label>
                    </>
                  )}
                  <div className="two">
                    <button
                      aria-pressed={!!r.stool}
                      onClick={() => patch({ stool: r.stool ? undefined : '✓' })}
                    >
                      Stuhl
                    </button>
                    <button aria-pressed={!!r.wet} onClick={() => patch({ wet: !r.wet })}>
                      Urin
                    </button>
                  </div>
                  {r.stool && (
                    <label>
                      Stuhlkürzel
                      <input
                        maxLength={4}
                        value={r.stool === '✓' ? '' : r.stool}
                        onChange={(e) => patch({ stool: e.target.value.trim() || '✓' })}
                      />
                    </label>
                  )}
                </>
              )}
              {feed}
            </>
          )}
          <label>
            Notiz
            <textarea
              maxLength={240}
              value={r.note ?? ''}
              onChange={(e) => patch({ note: e.target.value })}
            />
          </label>
          <button
            className="primary sticky"
            disabled={
              (mode === 'Zufüttern' && r.ml === undefined) ||
              (weight && !r.weight) ||
              (pump && [r.pump, r.pl, r.pr].every((x) => x === undefined))
            }
            onClick={() => save(r)}
          >
            Speichern
          </button>
          {row && <button onClick={() => save(null)}>Löschen</button>}
        </>
      )}
    </Sheet>
  )
}
export function Preferences({ b, commit, run }: { b: Book; commit: Commit; run: Run }) {
  const [p, P] = useState<Prefs>(b.settings),
    [base] = useState(b.rev(b.prefs))
  const [zone, Z] = useState(p.zone)
  return (
    <details>
      <summary>Bezugszeit und Optionen</summary>
      <label>
        Gemeinsame Zeitzone
        <input value={zone} onChange={(e) => Z(e.target.value)} />
      </label>
      <label>
        Geburtszeit oder Start ({p.zone})
        <input
          type="datetime-local"
          step="1"
          value={p.anchor ? iso(p.anchor, p.zone) : ''}
          onChange={(e) => {
            const s = e.target.value
            run(async () => P({ ...p, anchor: s ? parse(s, p.zone) : undefined }))
          }}
        />
      </label>
      <Num title="Geburtsgewicht (g)" max={99999} n={p.birth} set={(birth) => P({ ...p, birth })} />
      <label>
        <input type="checkbox" checked={!!p.pump} onChange={() => P({ ...p, pump: !p.pump })} /> Abpumpen
        anzeigen
      </label>
      <button onClick={() => run(() => commit([{ id: b.prefs, base, value: { ...p, zone } }]))}>
        Einstellungen speichern
      </button>
    </details>
  )
}
