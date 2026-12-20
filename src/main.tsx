import { useEffect, useState, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Moon,
  Sun,
  LockKeyhole,
  Clock,
  Notebook,
  SlidersHorizontal,
  ChevronRight,
  Play,
  Plus,
  Milk,
  Pause,
  ArrowRightLeft,
  Scale,
} from 'lucide-react'
import { Book } from './store'
import { Gate, Privacy, SignIn, type Run } from './access'
import { Editor, Preferences, Sheet, type Form, type Commit, type Change } from './editor'
import { Protocol } from './protocol'
import {
  automaticDuration,
  automaticMinutes,
  finishIfDue,
  fmt,
  nursing,
  sides,
  diaper,
  pumped,
  lastSide,
  duration,
  timer,
  totals,
  minutes,
  type Row,
  type Entry,
  type Side,
} from './domain'
import { random } from './wire'
import './style.css'

declare function applyTheme(): void
let offlineError = !('serviceWorker' in navigator)
let startupWorker = navigator.serviceWorker?.controller
if (!offlineError) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    startupWorker ??= navigator.serviceWorker.controller
  })
  navigator.serviceWorker
    .register('/sw.js', { updateViaCache: 'none' })
    .then((r) => {
      let checked = Date.now()
      const checkUpdate = () => {
        if (document.hidden || !navigator.onLine || Date.now() - checked < 60000) return
        checked = Date.now()
        void r.update().catch(() => {
          // Bei einem Netzfehler bleibt die geprüfte Offline-Version verfügbar.
          checked = 0
        })
      }
      document.addEventListener('visibilitychange', checkUpdate)
      window.addEventListener('online', checkUpdate)
      const sw = r.installing
      if (sw)
        sw.addEventListener('statechange', () => {
          offlineError = sw.state === 'redundant' && !r.active
        })
    })
    .catch(() => {
      offlineError = true
    })
}
function Nappy() {
  return (
    <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M2 5h20v7a10 10 0 0 1-20 0zM2 9h20M2 12q8 0 8 10M22 12q-8 0-8 10" />
    </svg>
  )
}
function actionIcon(i: number) {
  return <i className={'icon i' + i}>{[<Plus />, <Milk />, <Nappy />, <Clock />, <Scale />][i]}</i>
}
const active = (r: Entry, now: number) => totals([r], 0, Infinity, now)
function describe(r: Entry, z: string, now: number) {
  const s = active(r, now)
  return (
    [
      nursing(r) ? lastSide(r) + (r.parts ? ' · ' + minutes(s.L + s.R) + ' Min.' : '') : '',
      r.ml === null ? 'Menge unbekannt' : r.ml !== undefined ? r.ml + ' ml' : '',
      r.stool ? 'Stuhl' : '',
      r.wet ? 'Urin' : '',
      r.weight ? r.weight + ' g' : '',
      r.pump !== undefined || r.pl !== undefined || r.pr !== undefined
        ? 'Abgepumpt ' + pumped(r) + ' ml'
        : '',
      r.note,
    ]
      .filter(Boolean)
      .join(' · ') || fmt(r.at, z)
  )
}
function Home({
  b,
  now,
  rows,
  show,
  all,
  save,
}: {
  b: Book
  now: number
  rows: Row[]
  show: (v: Form) => void
  all: () => void
  save: (changes: Change[], undo?: string) => void
}) {
  const z = b.settings.zone,
    live = rows.find((r) => r.live),
    last = live ?? rows.findLast(nursing),
    bottle = rows.findLast((r) => r.ml !== undefined),
    wet = rows.findLast(diaper)
  const p = live?.parts?.at(-1),
    s = last && active(last, now),
    m = last ? Math.max(0, Math.floor((now - last.at) / 60000)) : 0
  const start = (side: Side) => {
    const at = Date.now()
    save([b.edit(b.live, { kind: 'entry', at, parts: [{ side, start: at }], live: true })])
  }
  const move = (action: Parameters<typeof timer>[1]) => {
    const entry = b.view.get(b.live)!.value as Entry
    const instant = Date.now()
    // Falls der Browser den letzten Takt verzögert hat, hat der automatische
    // Abschluss Vorrang vor Wechseln, Pause und manuellem Beenden.
    if (!entry || finishIfDue(entry, instant)) return
    const updated = timer(entry, action, instant)
    if (action === 'finish') save([b.edit(b.live, null), b.edit(random(), updated)], 'Beendet')
    else save([b.edit(b.live, updated)])
  }
  return (
    <>
      <div className="between today">
        <span>{fmt(now, z, 'cccc, d. MMMM')}</span>
        {fmt(now, z)} Uhr
      </div>
      <section className="hero">
        <b>
          {p
            ? (p.end ? 'Pause' : 'Stillen') + ' · ' + (p.side === 'L' ? 'Links' : 'Rechts')
            : 'Letztes Stillen'}
        </b>
        {!last ? (
          <>
            <h1>Noch kein Eintrag</h1>
            <p>Starte links oder rechts.</p>
          </>
        ) : (
          <>
            <h1 className={p ? 'clock' : ''}>
              {p
                ? duration(s!.L + s!.R)
                : m
                  ? 'Vor ' + (m >= 60 ? Math.floor(m / 60) + ' Std. ' : '') + (m % 60) + ' Min.'
                  : 'Gerade eben'}
            </h1>
            <p>
              {p ? 'Aktiv · ' : ''}Beginn {fmt(last.at, z)}
              {p ? (
                <>
                  {' '}
                  · vor {m} Min.
                  <br />
                  Abschnitt {duration((p.end ?? now) - p.start)}
                  <br />
                  Auto-Stopp nach {automaticMinutes} Min. aktiv
                </>
              ) : last.parts ? (
                ' · ' + minutes(s!.L + s!.R) + ' Min. aktiv'
              ) : (
                ''
              )}
            </p>
            {p ? (
              <>
                <span className="badge">Links {duration(s!.L)}</span>{' '}
                <span className="badge">Rechts {duration(s!.R)}</span>
              </>
            ) : (
              <>
                <span className="badge">{lastSide(last)}</span>{' '}
                {last.parts && sides(last).L && sides(last).R ? 'Beidseitig' : ''}
                {last.parts && s!.L + s!.R === automaticDuration && (
                  <small className="timer-limit">
                    10-Minuten-Grenze erreicht · Zeit im Eintrag korrigierbar
                  </small>
                )}
              </>
            )}
          </>
        )}
      </section>
      {live ? (
        <>
          <div className="two">
            <button className="primary" disabled={!!p?.end} onClick={() => move('switch')}>
              <ArrowRightLeft />
              Wechseln
            </button>
            <button onClick={() => move(p?.end ? 'resume' : 'pause')}>
              {p?.end ? (
                <>
                  <Play />
                  Fortsetzen
                </>
              ) : (
                <>
                  <Pause />
                  Pause
                </>
              )}
            </button>
            <button onClick={() => save([b.edit(b.live, null)], 'Verworfen')}>Verwerfen</button>
            <button className="primary" onClick={() => move('finish')}>
              Beenden
            </button>
          </div>
          <button className="link" onClick={() => show({ mode: 'Timer korrigieren', row: live })}>
            Zeiten korrigieren
          </button>
        </>
      ) : (
        <div className="two starts">
          {(['L', 'R'] as const).map((x) => (
            <button key={x} className="primary" onClick={() => start(x)}>
              <Play size={16} fill="currentColor" />
              {x === 'L' ? 'Links' : 'Rechts'} starten
            </button>
          ))}
        </div>
      )}
      <div className="quick">
        {['Eintrag', 'Zufüttern', 'Windel'].map((mode, i) => (
          <button key={mode} onClick={() => show({ mode })}>
            {actionIcon(i)}
            {mode}
          </button>
        ))}
      </div>
      <div className="between last">
        <span>Zufüttern {bottle ? fmt(bottle.at, z, 'dd.MM. HH:mm') : '–'}</span>
        <span>Windel {wet ? fmt(wet.at, z, 'dd.MM. HH:mm') : '–'}</span>
      </div>
      <div className="between">
        <h2>Letzte Einträge</h2>
        <button className="link" onClick={all}>
          Alle anzeigen <ChevronRight size={17} />
        </button>
      </div>
      <div className="card">
        {rows
          .slice(-5)
          .reverse()
          .map((r) => {
            const i = nursing(r) ? 3 : r.ml !== undefined ? 1 : diaper(r) ? 2 : r.weight ? 4 : 0
            return (
              <button
                className="recent"
                key={r.id}
                onClick={() => show({ mode: 'Korrigieren', row: r })}
              >
                {actionIcon(i)}
                <span>
                  {['Eintrag', 'Zufüttern', 'Windel', 'Stillen', 'Wiegen'][i]}
                  <small>{describe(r, z, now)}</small>
                </span>
                {fmt(r.at, z)}
                <ChevronRight size={17} />
              </button>
            )
          })}
        {!rows.length && <p className="center">Hier erscheinen eure Einträge.</p>}
      </div>
      <div className="two">
        <button onClick={() => show({ mode: 'Wiegen' })}>Wiegen</button>
        {b.settings.pump && <button onClick={() => show({ mode: 'Abpumpen' })}>Abpumpen</button>}
      </div>
    </>
  )
}
function Conflicts({ b, run }: { b: Book; run: Run }) {
  const op = b.state.conflicts[0]
  const [edits, E] = useState<Change[]>([])
  useEffect(() => {
    void Promise.all(op.items.map(async (p) => b.edit(p.id, await b.unpack(p)))).then(E)
  }, [op, b])
  function detail(v: Change['value']) {
    if (!v) return 'Gelöscht / frei'
    if (v.kind === 'prefs') return JSON.stringify(v)
    const z = b.settings.zone
    return (
      fmt(v.at, z, 'dd.MM. HH:mm:ss') +
      ' · ' +
      describe(v, z, Date.now()) +
      ' ' +
      (v.parts ?? [])
        .map((p) => p.side + ' ' + fmt(p.start, z) + '–' + (p.end ? fmt(p.end, z) : 'offen'))
        .join(', ') +
      ' ' +
      [v.stool, v.method, v.milk].filter(Boolean).join(' ')
    )
  }
  return (
    <section>
      <h2>Konflikt prüfen</h2>
      {edits.map((e) => (
        <div key={e.id}>
          <p>Hier · {detail(e.value)}</p>
          <p>Gemeinsam · {detail(b.view.get(e.id)?.value ?? null)}</p>
        </div>
      ))}
      <button onClick={() => run(() => b.write([], op.id))}>Gemeinsamen Stand behalten</button>
      <button disabled={!edits.length} onClick={() => run(() => b.write(edits, op.id))}>
        Lokale Fassung übernehmen
      </button>
    </section>
  )
}
function App() {
  const [book, B] = useState<Book>(),
    [page, P] = useState(0),
    [protocolView, resetProtocol] = useState(0),
    [form, F] = useState<Form>(),
    [error, E] = useState(''),
    [now, T] = useState(Date.now()),
    [undo, U] = useState<{ edits: Change[]; title: string }>(),
    [, refresh] = useState(0)
  const busy = useRef(false),
    click = useRef(0),
    hide = useRef<number>(0)
  const repaint = () => refresh((x) => x + 1)
  const run: Run = async (fn) => {
    if (busy.current) return
    busy.current = true
    E('')
    try {
      await fn()
    } catch (err) {
      E(err instanceof Error ? err.message : 'Bitte erneut versuchen.')
    } finally {
      busy.current = false
    }
  }
  function lock() {
    if (book) book.stopped = true
    B(undefined)
    P(0)
    F(undefined)
    U(undefined)
    E('')
  }
  const liveRevision = book?.rev(book.live)
  const [timerError, setTimerError] = useState('')
  useEffect(() => {
    if (!book || !liveRevision) return
    // Nach dem Aufwachen kann der letzte angezeigte Takt veraltet sein.
    // Die lokale Speicherung hängt nicht von einem laufenden Netzabruf ab.
    void book.finishTimer(Date.now()).then(
      () => {
        if (!book.stopped) setTimerError('')
      },
      () => {
        if (!book.stopped)
          setTimerError(
            'Automatisches Speichern fehlgeschlagen. Speicherplatz prüfen. Die App versucht es erneut.',
          )
      },
    )
  }, [book, liveRevision, now])
  useEffect(() => {
    let id = 0,
      wait = 10000,
      timeout = 0,
      pollNumber = 0
    const tick = setInterval(() => T(Date.now()), 1000)
    const poll = async () => {
      const num = ++pollNumber
      clearTimeout(id)
      if (!book || book.stopped || document.hidden) return
      await book.sync()
      if (num !== pollNumber) return
      wait = book.status === 'Abgeglichen' ? 10000 : Math.min(120000, wait * 2)
      if (!book.stopped && !document.hidden) id = window.setTimeout(poll, wait)
    }
    function visibility() {
      document.body.classList.toggle('hidden', document.hidden)
      clearTimeout(timeout)
      if (document.hidden) {
        hide.current = Date.now()
        if (book) timeout = window.setTimeout(lock, Number(localStorage.delay || 5) * 60000)
      } else {
        T(Date.now())
        if (book && hide.current && Date.now() - hide.current >= Number(localStorage.delay || 5) * 60000)
          lock()
        else void poll()
        hide.current = 0
      }
    }
    if (book) book.notify = repaint
    const connected = window.setTimeout(() => {
      if (book) {
        book.connected = false
        repaint()
      }
    }, 3000)
    void poll()
    addEventListener('online', poll)
    addEventListener('offline', poll)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      clearTimeout(connected)
      clearInterval(tick)
      clearTimeout(id)
      clearTimeout(timeout)
      removeEventListener('online', poll)
      removeEventListener('offline', poll)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [book])
  useEffect(() => {
    if (!undo) return
    const id = setTimeout(() => U(undefined), 12000)
    return () => clearTimeout(id)
  }, [undo])
  function go(i: number) {
    if (i === 1 && page === 1) resetProtocol((v) => v + 1)
    P(i)
    window.scrollTo(0, 0)
  }
  function theme(mode: string) {
    localStorage.theme = mode
    applyTheme()
    repaint()
  }
  const isDark = document.documentElement.dataset.mode === 'dark'
  let body: ReactNode
  if (!book) body = <Gate run={run} launch={B} />
  else {
    const b = book,
      rows = b.rows,
      p = b.settings,
      open = b.state.queue.length
    const commit: Commit = async (edits, title) => {
      const before = edits.map((e) => b.view.get(e.id)?.value ?? null)
      await b.write(edits)
      if (title) U({ title, edits: edits.map((e, i) => b.edit(e.id, before[i])) })
    }
    body = (
      <>
        <main>
          {startupWorker && navigator.serviceWorker.controller !== startupWorker && page < 2 && !form && (
            <button onClick={() => location.reload()}>Neue Version laden</button>
          )}
          {offlineError && <p role="alert">Offline-Start nicht eingerichtet. Online neu laden.</p>}
          {timerError && <p role="alert">{timerError}</p>}
          {b.connected && <small>Verbunden</small>}
          <div className="status" role="status">
            {b.state.conflicts.length
              ? 'Konflikt prüfen'
              : open && b.status === 'Abgeglichen'
                ? 'Abgleich läuft'
                : b.status}
            {open ? ' · ' + open + (open === 1 ? ' Änderung offen' : ' Änderungen offen') : ''}
          </div>
          {b.status === 'Anmeldung erforderlich' && (
            <SignIn renew run={run} done={() => b.sync()} credential={b.local?.cred} />
          )}
          {!!b.state.conflicts.length && !b.busy && <Conflicts b={b} run={run} />}
          {page === 0 ? (
            <Home
              {...{ b, rows, now }}
              show={F}
              all={() => go(1)}
              save={(edits, title) => {
                if (Date.now() - click.current > 500) {
                  click.current = Date.now()
                  run(() => commit(edits, title))
                }
              }}
            />
          ) : page === 1 ? (
            <Protocol key={protocolView} {...{ rows, p, now }} show={F} openTimer={() => go(0)} />
          ) : page === 2 ? (
            <>
              <h2>Mehr</h2>
              <Preferences b={b} commit={commit} run={run} key={b.rev(b.prefs)} />
              <button onClick={() => F({ mode: 'Wiegen' })}>Wiegen</button>
              <details>
                <summary>Gewichtsverlauf</summary>
                {rows
                  .filter((r) => r.weight)
                  .reverse()
                  .map((row) => (
                    <button key={row.id} onClick={() => F({ mode: 'Korrigieren', row })}>
                      {fmt(row.at, p.zone, 'dd.MM.yy HH:mm')} · {row.weight} g
                    </button>
                  ))}
              </details>
              <label>
                Darstellung
                <select value={localStorage.theme || 'system'} onChange={(e) => theme(e.target.value)}>
                  <option value="system">System</option>
                  <option value="light">Tag</option>
                  <option value="dark">Nacht</option>
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={localStorage.large === '1'}
                  onChange={(e) => {
                    localStorage.large = e.target.checked ? '1' : '0'
                    applyTheme()
                    repaint()
                  }}
                />{' '}
                Größere Schrift
              </label>
              <button onClick={() => go(3)}>
                <LockKeyhole />
                Datenschutz und Sicherung
              </button>
            </>
          ) : (
            <Privacy book={b} run={run} lock={lock} />
          )}
        </main>
        <nav>
          {['Jetzt', 'Protokoll', 'Mehr'].map((s, i) => (
            <button
              key={s}
              aria-current={Math.min(page, 2) === i ? 'page' : undefined}
              onClick={() => go(i)}
            >
              <i>{[<Clock />, <Notebook />, <SlidersHorizontal />][i]}</i>
              {s}
            </button>
          ))}
        </nav>
        {form && <Editor b={b} form={form} commit={commit} run={run} close={() => F(undefined)} />}
        {undo && (
          <button
            className="toast"
            onClick={() =>
              run(async () => {
                await b.write(undo.edits)
                U(undefined)
              })
            }
          >
            {undo.title} · Rückgängig
          </button>
        )}
      </>
    )
  }
  return (
    <>
      <header className="brand">
        <img src="/drop.svg" alt="" />
        Stillzeit
        {book && (
          <button aria-label="Datenschutz" onClick={() => go(3)}>
            <LockKeyhole />
          </button>
        )}
        <button
          aria-label={isDark ? 'Tagmodus' : 'Nachtmodus'}
          onClick={() => theme(isDark ? 'light' : 'dark')}
        >
          {isDark ? <Sun /> : <Moon />}
        </button>
      </header>
      {body}
      {error && (
        <Sheet title="Hinweis" close={() => E('')}>
          <p role="alert">{error}</p>
          <button onClick={() => E('')}>OK</button>
        </Sheet>
      )}
    </>
  )
}
const root = createRoot(document.getElementById('root')!)
if (!window.isSecureContext || !crypto.subtle || !window.indexedDB || !navigator.locks)
  root.render(<p>Sicherer Browser mit Web Crypto und lokalem Speicher erforderlich.</p>)
else
  void navigator.locks.request('stillzeit', { ifAvailable: true }, async (l) => {
    if (!l) {
      root.render(<p>Stillzeit ist bereits geöffnet. Anderes Fenster schließen und neu laden.</p>)
      return
    }
    root.render(<App />)
    await new Promise(() => {})
  })
