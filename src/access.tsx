import { useEffect, useRef, useState, type ReactNode } from 'react'
import { get } from 'idb-keyval'
import QR from 'qrcode'

import { KeyRound, ScanLine, ShieldCheck, Smartphone, LockKeyhole } from 'lucide-react'
import {
  Book,
  api,
  login,
  prepareLogin,
  PasskeyError,
  type LoginAttempt,
  register,
  revoke,
  readDevice,
  unseal,
  protect,
  type Info,
  type Device,
  preview,
  logout,
} from './store'
import { seal, open, recover, verify, transfer, recoveryCode, generate } from './crypto'
import { random } from './wire'
export type Run = (fn: () => Promise<unknown>) => void
export type Launch = (b: Book) => void
export function printLocal() {
  if (
    confirm(
      'Die Ausgabe ist im Klartext lesbar. Nur an einem privaten Ort drucken oder als PDF sichern. Fortfahren?',
    )
  )
    window.print()
}
function Scanner({ done }: { done: (s: string) => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let stream: MediaStream | undefined,
      stop = false,
      timer = 0
    function end() {
      stop = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
    async function scan() {
      const { default: jsQR } = await import('jsqr')
      if (stop) return
      const video = ref.current!,
        c = document.createElement('canvas'),
        ctx = c.getContext('2d', { willReadFrequently: true })!
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      })
      if (stop) return end()
      video.srcObject = stream
      await video.play()
      c.width = video.videoWidth
      c.height = video.videoHeight
      function frame() {
        if (stop) return
        ctx.drawImage(video, 0, 0)
        const code = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
        if (code) {
          end()
          done(code.data)
        } else timer = window.setTimeout(frame, 180)
      }
      frame()
    }
    void scan().catch(() => {
      end()
      setError(true)
    })
    document.addEventListener('visibilitychange', end)
    return () => {
      end()
      document.removeEventListener('visibilitychange', end)
    }
  }, [])
  return error ? (
    <p>Kamera nicht verfügbar. Bitte Code eingeben.</p>
  ) : (
    <video muted playsInline ref={ref} />
  )
}
export function SignIn({
  run,
  done,
  renew = false,
  credential,
}: {
  run: Run
  done: () => Promise<void>
  renew?: boolean
  credential?: string
}) {
  const [setup, S] = useState(false),
    [scan, C] = useState(false),
    [code, K] = useState(''),
    [persist, P] = useState(false),
    [registered, setRegistered] = useState<string>(),
    [problem, setProblem] = useState(''),
    [retry, setRetry] = useState<LoginAttempt>()

  async function signIn(attempt?: LoginAttempt) {
    setRetry(undefined)
    setProblem('')
    try {
      await login(persist, false, attempt, registered ?? credential)
    } catch (error) {
      if (!(error instanceof PasskeyError)) throw error
      setProblem(error.message)
      // Das Gerät hat die erste Anfrage beendet. Niemals eine Challenge wiederverwenden.
      setRetry(await prepareLogin())
      return
    }
    await done()
  }
  function submit(v: string) {
    C(false)
    run(async () => {
      setRegistered(await register(v))
      S(false)
      K('')
      await signIn()
    })
  }
  return (
    <>
      {!renew && (
        <div className="hero">
          <b>Gemeinsam festhalten</b>
          <h1>Euer Stillprotokoll</h1>
          <p>Privat auf euren Geräten</p>
          <span className="badge">
            <LockKeyhole size={15} /> Ende-zu-Ende verschlüsselt
          </span>
        </div>
      )}
      <h2>{setup ? 'Zugang einrichten' : renew ? 'Anmeldung erforderlich' : 'Willkommen'}</h2>
      <label>
        <input type="checkbox" checked={persist} onChange={(e) => P(e.target.checked)} /> Privates Gerät
        · 30 Tage angemeldet bleiben
      </label>
      {setup ? (
        <>
          <p>Benutze den einmaligen Zugangscode für deinen eigenen Passkey. Er gilt 15 Minuten.</p>
          <button onClick={() => C(!scan)}>
            <ScanLine />
            {scan ? 'Scanner schließen' : 'QR-Code scannen'}
          </button>
          {scan && <Scanner done={submit} />}
          <label>
            Code eingeben
            <input
              autoComplete="off"
              spellCheck={false}
              value={code}
              onChange={(e) => K(e.target.value)}
            />
          </label>
          <button className="primary" onClick={() => submit(code)}>
            Passkey erstellen
          </button>
          <button
            onClick={() => {
              S(false)
              C(false)
            }}
          >
            Zurück
          </button>
        </>
      ) : (
        <>
          {registered && <p>Passkey erstellt. Der Zugangscode ist verbraucht.</p>}
          {problem && (
            <section className="login-help">
              <p role="alert">{problem}</p>
              {retry && (
                <button className="primary" onClick={() => run(() => signIn(retry))}>
                  Passkey auf diesem Gerät verwenden
                </button>
              )}
              <small>
                Auf Android kannst du Stillzeit direkt in Chrome öffnen und das Konto prüfen, in dem du
                den Passkey gespeichert hast. Die App-Daten bitte behalten.
              </small>
            </section>
          )}
          <button className={retry ? '' : 'primary'} onClick={() => run(() => signIn())}>
            <KeyRound />
            Mit Passkey anmelden
          </button>
          {!renew && !registered && <button onClick={() => S(true)}>Zugang einrichten</button>}
        </>
      )}
    </>
  )
}
export function Emergency({
  run,
  save,
  gen,
  cancel,
}: {
  run: Run
  save: (code: string) => Promise<void>
  gen: number
  cancel?: () => void
}) {
  const [code, K] = useState(''),
    [answer, A] = useState('')
  useEffect(() => {
    void recoveryCode().then(K)
  }, [])
  return (
    <section className="emergency">
      <h2>Notfallzettel · Stillzeit v1</h2>
      <p>Schlüsselgeneration {gen} · Einmalige Anzeige</p>
      <p>
        Ohne diesen Schlüssel und ohne entsperrbares Handy sind die Inhalte dauerhaft verloren. Getrennt
        von Handy und Sicherungsdatei aufbewahren.
      </p>
      <code>{code}</code>
      <div className="noPrint">
        <button onClick={printLocal}>Lokal drucken</button>
        <label>
          Zur Kontrolle die ersten zwei Gruppen eingeben
          <input
            autoComplete="off"
            spellCheck={false}
            value={answer}
            onChange={(e) => A(e.target.value)}
          />
        </label>
        <button
          className="primary"
          disabled={
            !code || answer.toUpperCase().replace(/[-\s]/g, '') !== code.replaceAll('-', '').slice(0, 8)
          }
          onClick={() => run(() => save(code))}
        >
          Gesichert und bestätigen
        </button>
        {cancel && <button onClick={cancel}>Abbrechen</button>}
      </div>
    </section>
  )
}
export function Gate({ run, launch }: { run: Run; launch: Launch }) {
  const [device, D] = useState<Device>(),
    [info, I] = useState<Info | null>(),
    [key, K] = useState(''),
    [text, T] = useState(''),
    [scan, C] = useState(false),
    [lost, L] = useState(false),
    [revoking, R] = useState(false)
  async function refresh() {
    I(await api('info'))
    T('')
  }
  useEffect(() => {
    run(async () => {
      if (await get('logout')) {
        R(true)
        try {
          await revoke()
        } catch {
          return
        }
        R(false)
      }
      const d = await readDevice()
      D(d)
      if (d?.local) return
      try {
        await refresh()
      } catch {
        I(null)
      }
    })
  }, [])
  function receive(s: string) {
    C(false)
    run(async () => {
      const m = info!.meta!,
        slot = info!.slot,
        { id, key } = transfer(s, m, slot)
      const { box, expires } = await api('take', { id, pid: m.pid, gen: m.gen })
      K(await verify(await open(key, m, 'transfer', id, slot, box, expires), m))
      T('')
    })
  }
  async function connect(mode: string) {
    const l = mode === 'temp' ? undefined : await protect(key, info!, mode === 'trust')
    const book = await new Book(key, info!.meta!, info!.slot, l).start(device)
    book.connected = true
    launch(book)
  }
  let content: ReactNode
  if (revoking)
    content = (
      <>
        <p>Serverseitiger Widerruf steht aus. Bitte online gehen.</p>
        <button onClick={() => location.reload()}>Erneut versuchen</button>
      </>
    )
  else if (device?.local && !lost)
    content = (
      <>
        <div className="hero">
          <ShieldCheck />
          <h1>Geschützt</h1>
          <p>
            Elternteil {device.local.slot} · {device.local.key ? 'Vertrautes Gerät' : 'Passkey mit PRF'}
          </p>
        </div>
        <button
          className="primary"
          onClick={() =>
            run(async () => {
              const l = device.local!
              launch(await new Book(await unseal(l), l.meta, l.slot, l).start(device))
            })
          }
        >
          Lokal entsperren
        </button>
        <button
          onClick={() => {
            L(true)
            I(null)
          }}
        >
          Andere Freigabe verwenden
        </button>
      </>
    )
  else if (info === undefined) content = <p>Gerät wird geprüft …</p>
  else if (!info) content = <SignIn run={run} done={refresh} credential={device?.local?.cred} />
  else if (key)
    content = (
      <>
        <h2>Lokaler Schutz</h2>
        <p>
          Offline gespeicherte Daten können ohne erneute Online-Prüfung lesbar bleiben. Ein Widerruf
          löscht keine lokalen Kopien.
        </p>
        <button className="primary" onClick={() => run(() => connect('prf'))}>
          Passkey mit PRF testen
        </button>
        <p>Zweimal bestätigen. Teste danach das Entsperren auch nach einem Neustart ohne Netz.</p>
        <p>
          Der Komfortmodus schützt schwächer. Ein kompromittiertes Browserprofil oder ein entsperrtes
          Gerät kann den lokalen Schlüssel verwenden.
        </p>
        <button
          onClick={() => {
            if (confirm('Schwächeren lokalen Schutz ausdrücklich akzeptieren?'))
              run(() => connect('trust'))
          }}
        >
          Diesem Gerät vertrauen
        </button>
        <button onClick={() => run(() => connect('temp'))}>Nur vorübergehend entsperren</button>
        <small>Später erneut Freigabe oder Notfallschlüssel nötig.</small>
      </>
    )
  else if (!info.meta)
    content =
      info.slot === 'A' ? (
        <Emergency
          gen={1}
          run={run}
          save={async (code) => {
            const v = await generate(code)
            await api('init', { meta: v.meta })
            I({ ...info, meta: v.meta })
            K(v.key)
          }}
        />
      ) : (
        <>
          <h2>Warten auf Elternteil A</h2>
          <button onClick={() => run(refresh)}>Erneut prüfen</button>
        </>
      )
  else
    content = (
      <>
        <h2>Freigabe erforderlich</h2>
        <p>
          Elternteil {info.slot} · Am entsperrten Gerät „Mehr → Datenschutz → Handy verbinden“ wählen.
        </p>
        <button className="primary" onClick={() => C(!scan)}>
          <ScanLine />
          {scan ? 'Abbrechen' : 'Freigabe scannen'}
        </button>
        {scan && <Scanner done={receive} />}
        <label>
          Code eingeben
          <textarea
            value={text}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => T(e.target.value)}
          />
        </label>
        <button onClick={() => receive(text)}>Freigabecode prüfen</button>
        <p>
          Oder den separat gesicherten Notfallschlüssel der Generation {info.meta.gen} oben eingeben.
        </p>
        <button
          onClick={() =>
            run(async () => {
              K(await recover(text, info.meta!))
              T('')
            })
          }
        >
          Wiederherstellen
        </button>
      </>
    )
  return (
    <main className="access">
      {content}
      {(device || info) && (
        <button
          className="link"
          onClick={() => run(() => leave(device?.state.queue.length || device?.state.conflicts.length))}
        >
          Abmelden
        </button>
      )}
    </main>
  )
}
async function leave(pending?: number, b?: Book, reset = false) {
  if (
    confirm(
      (pending ? 'Offene Änderungen gehen verloren! ' : '') +
        'Lokale Daten und Schlüssel löschen und abmelden? Gemeinsame Einträge bleiben erhalten.',
    )
  ) {
    if (b) b.stopped = true
    if (reset) {
      localStorage.removeItem('large')
      localStorage.removeItem('theme')
      localStorage.removeItem('delay')
    }
    try {
      await logout()
    } finally {
      location.reload()
    }
  }
}
function Send({ book: b, run, close }: { book: Book; run: Run; close: () => void }) {
  const [target, T] = useState(b.slot === 'A' ? 'B' : 'A'),
    [share, S] = useState<{ code: string; url: string; id: string; expires: number }>()
  useEffect(() => {
    if (!share) return
    let active = true
    const clear = () => {
      S(undefined)
      void b.call('cancel', { id: share.id }).catch(() => {})
    }
    const expire = window.setTimeout(clear, Math.max(0, share.expires - Date.now()))
    const id = setInterval(() => {
      void b
        .call('status', { id: share.id })
        .then((r) => {
          if (active && !r.pending) S(undefined)
        })
        .catch(() => {})
    }, 2500)
    document.addEventListener('visibilitychange', clear)
    return () => {
      active = false
      clearInterval(id)
      clearTimeout(expire)
      document.removeEventListener('visibilitychange', clear)
      void b.call('cancel', { id: share.id }).catch(() => {})
    }
  }, [share])
  return (
    <>
      <h2>Handy verbinden</h2>
      <div className="pair">
        <Smartphone size={86} />
        <LockKeyhole />
        <Smartphone size={86} />
      </div>
      <h3>Zweites Handy freigeben</h3>
      <p>Am zweiten Handy mit dem eigenen Passkey anmelden und „Freigabe scannen“ wählen.</p>
      {share ? (
        <>
          <img className="qr" src={share.url} alt="Freigabe für das zweite Handy" />
          <details>
            <summary>Vollständiger Code</summary>
            <code>{share.code}</code>
          </details>
        </>
      ) : (
        <>
          <label>
            Angemeldeter Zielzugang
            <select value={target} onChange={(e) => T(e.target.value)}>
              <option value="A">Elternteil A</option>
              <option value="B">Elternteil B</option>
            </select>
          </label>
          <button
            className="primary"
            onClick={() =>
              run(async () => {
                await login(false, true)
                const key = random(),
                  id = random(),
                  expires = Date.now() + 115000
                const box = await seal(key, b.meta, 'transfer', id, target, b.key, expires)
                const code = ['SZ1', b.meta.pid, b.meta.gen, target, id, key].join('.')
                await b.call('send', { target, id, expires, box })
                S({ code, id, expires, url: await QR.toDataURL(code, { width: 440 }) })
              })
            }
          >
            QR-Code anzeigen
          </button>
        </>
      )}
      <p>Nur direkt am zweiten Handy scannen. Kein Foto speichern. Maximal zwei Minuten gültig.</p>
      <button onClick={close}>Abbrechen</button>
    </>
  )
}
export function Privacy({ book: b, run, lock }: { book: Book; run: Run; lock: () => void }) {
  const [mode, M] = useState(''),
    [file, F] = useState<File>(),
    [code, C] = useState(''),
    [data, D] = useState<Awaited<ReturnType<typeof preview>>>()
  const pending = b.state.queue.length + b.state.conflicts.length
  if (mode === 'send') return <Send book={b} run={run} close={() => M('')} />
  if (mode === 'rotate')
    return (
      <Emergency
        run={run}
        gen={b.meta.gen + 1}
        cancel={() => M('')}
        save={async (c) => {
          const v = await generate(c, b.meta, [b.live, b.prefs])
          await b.replace(
            [...b.view].map(([id, r]) => [id, r.value]),
            v.key,
            v.meta,
          )
          b.stopped = true
          location.reload()
        }}
      />
    )
  return (
    <>
      <h2>Datenschutz</h2>
      <p>
        Elternteil {b.slot} · Schlüsselgeneration {b.meta.gen} ·{' '}
        {b.local ? (b.local.key ? 'Vertrautes Gerät' : 'PRF') : 'Temporär'}
      </p>
      <p>
        Nur freigegebene Geräte lesen die Inhalte. Größen, technische Kennungen und Zugriffszeiten
        bleiben sichtbar. Ein Widerruf entfernt keine Offline-Kopien.
      </p>
      <button onClick={() => M('send')}>Handy verbinden</button>
      <button onClick={lock}>Jetzt sperren</button>
      <label>
        Im Hintergrund sperren nach
        <select
          defaultValue={localStorage.delay || '5'}
          onChange={(e) => (localStorage.delay = e.target.value)}
        >
          {[1, 5, 15, 30].map((t) => (
            <option key={t} value={t}>
              {t} Minuten
            </option>
          ))}
        </select>
      </label>
      <h3>Sicherung · {pending} Änderungen offen</h3>
      <button
        disabled={!!b.state.conflicts.length}
        onClick={() =>
          run(async () => {
            const url = URL.createObjectURL(
              new Blob([await b.backup()], { type: 'application/octet-stream' }),
            )
            const a = document.createElement('a')
            a.href = url
            a.download = 'Stillzeit-G' + b.meta.gen + (pending ? '-offen' : '') + '.stillzeit'
            a.click()
            setTimeout(() => URL.revokeObjectURL(url), 20000)
          })
        }
      >
        Verschlüsselte Sicherung erstellen
      </button>
      <details>
        <summary>Sicherung in leeres Protokoll einlesen</summary>
        <input
          aria-label="Sicherungsdatei"
          type="file"
          onChange={(e) => {
            F(e.target.files?.[0])
            D(undefined)
          }}
        />
        <label>
          Notfallschlüssel der Datei
          <input
            type="password"
            autoComplete="off"
            value={code}
            onChange={(e) => {
              C(e.target.value)
              D(undefined)
            }}
          />
        </label>
        <button
          disabled={!file}
          onClick={() => run(async () => D(await preview(await file!.text(), code, b)))}
        >
          Lokal prüfen
        </button>
        {data && (
          <>
            <p>
              Generation {data.gen} · {data.values.length} Datensätze · {data.pending} offen
            </p>
            <button
              disabled={!!b.view.size}
              onClick={() =>
                run(async () => {
                  if (confirm('In leeres Ziel importieren?')) {
                    await b.replace(data.values, b.key, b.meta)
                    location.reload()
                  }
                })
              }
            >
              Import bestätigen
            </button>
          </>
        )}
      </details>
      <button
        onClick={() => {
          if (
            confirm(
              'Verlorenen Zugang zuerst vom Betreiber sperren lassen. Alle Geräte müssen erneut verbunden werden. Alter Schlüssel und alte Sicherungen bleiben für alte Daten gültig. Weiter?',
            )
          )
            M('rotate')
        }}
      >
        Schlüssel wechseln
      </button>
      <button onClick={() => run(() => leave(pending, b))}>Abmelden</button>
      <button onClick={() => run(() => leave(pending, b, true))}>Dieses Gerät zurücksetzen</button>
    </>
  )
}
