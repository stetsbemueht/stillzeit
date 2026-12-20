import { get, set, del, createStore } from 'idb-keyval'
import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'
import { random, type Meta, type Box, type Packet, type Op } from './wire'
import { completionId, open, seal, verify, recover, prf, stateIDs } from './crypto'
import { finishIfDue, validate, type Value, type Row, defaults } from './domain'
export class Http extends Error {
  constructor(public status: number) {
    super(
      (
        {
          401: 'Anmeldung erforderlich',
          403: 'Zugang oder Code ungültig.',
          409: 'Stand geändert. Bitte erneut abgleichen.',
          412: 'Anderer Schlüsselstand. Offene Änderungen sichern und Gerät neu verbinden.',
          429: 'Bitte eine Minute warten.',
        } as Record<number, string>
      )[status] || 'Anfrage fehlgeschlagen. Eingaben prüfen.',
    )
  }
}
export async function api(path: string, body: unknown = {}) {
  const res = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  })
  if (!res.ok) throw new Http(res.status)
  return res.json()
}
export async function register(code: string) {
  const clean = code.toUpperCase().replace(/[-\s]/g, '')
  if (!/^[A-F0-9]{32}$/.test(clean)) throw Error('Zugangscode mit 32 Zeichen eingeben.')
  const response = await startRegistration({ optionsJSON: await api('register', { code: clean }) })
  await api('registered', { response: { ...response, clientExtensionResults: {} } })
  return response.id
}

export class PasskeyError extends Error {}
export type LoginAttempt = { options: PublicKeyCredentialRequestOptionsJSON; until: number }

export async function prepareLogin(confirm = false): Promise<LoginAttempt> {
  const until = Date.now() + 90000
  try {
    const options = await api(confirm ? 'confirm' : 'login')
    return { options, until }
  } catch (error) {
    if (error instanceof Http) throw error
    throw Error('Die Anmeldung konnte nicht gestartet werden. Bitte Internetverbindung prüfen.')
  }
}

export async function login(
  persist: boolean,
  confirm = false,
  prepared?: LoginAttempt,
  credential?: string,
) {
  // Beim zweiten Versuch liegt die Challenge vor dem Tippen bereit. Zwischen
  // der Geste und dem Aufruf des Passwortmanagers darf dann kein await stehen.
  const attempt = prepared ?? (await prepareLogin(confirm))
  if (attempt.until <= Date.now())
    throw new PasskeyError('Der Anmeldeversuch ist abgelaufen. Bitte erneut tippen.')
  const options = { ...attempt.options }
  if (prepared && credential) options.allowCredentials = [{ id: credential, type: 'public-key' }]
  let response
  try {
    response = await startAuthentication({
      optionsJSON: options,
      overrideGetOptions: prepared
        ? ({ publicKey }) => ({
            publicKey: Object.assign(publicKey!, { hints: ['client-device'] }),
            mediation: 'required',
          })
        : undefined,
    })
  } catch (error) {
    const name = error instanceof Error ? error.name : ''
    if (!window.PublicKeyCredential || name === 'SecurityError') {
      throw Error(
        'Passkey-Anmeldung hier nicht verfügbar. Öffne Stillzeit direkt im Browser über die ursprüngliche Adresse.',
      )
    }
    if (name === 'AbortError' || (name === 'NotAllowedError' && !/unknown/i.test(String(error))))
      throw new PasskeyError('Passkey-Anfrage abgebrochen oder nicht bestätigt. Bitte erneut versuchen.')
    throw new PasskeyError(
      'Das Gerät konnte den Passkey nicht öffnen. Prüfe, ob der Passwortmanager mit dem zuletzt erstellten Stillzeit-Passkey aktiv ist.',
    )
  }
  try {
    await api(confirm ? 'confirmed' : 'signed', {
      response: { ...response, clientExtensionResults: {} },
      private: persist,
    })
  } catch (error) {
    if (error instanceof Http) {
      if (error.status !== 400 && error.status !== 403) throw error
      throw new PasskeyError(
        'Der Server konnte den Passkey nicht bestätigen. Wähle den neuesten Passkey für deinen Zugang und versuche es erneut.',
      )
    }
    throw Error(
      'Die Antwort des Geräts konnte nicht übermittelt werden. Bitte Internetverbindung prüfen.',
    )
  }
}
export type Info = { slot: string; cred: string; meta: Meta | null; targets: string[] }
export type Local = { meta: Meta; cred: string; slot: string; salt: string; key?: CryptoKey; box: Box }
export async function unseal(l: Local) {
  return verify(
    await open(l.key ?? (await prf(l.cred, l.salt)), l.meta, 'device', l.cred, l.salt, l.box),
    l.meta,
  )
}
export async function protect(key: string, info: Info, trust: boolean) {
  const { meta, cred, slot } = info,
    salt = random()
  const local = trust
    ? await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    : undefined
  const secret = local ?? (await prf(cred, salt))
  const box = await seal(secret, meta!, 'device', cred, salt, key)
  const l = { meta: meta!, cred, slot, salt, key: local, box }
  if ((await unseal(l)) !== key) throw Error('Lokaler Test fehlgeschlagen.')
  return l
}
type State = {
  cursor: number
  server: Record<string, Packet>
  queue: Op[]
  conflicts: Op[]
  seen: Record<string, string>
}
const empty = (): State => ({ cursor: 0, server: {}, queue: [], conflicts: [], seen: {} })
export type Device = { local?: Local; state: State; meta: Meta }
export const readDevice = () => get<Device>('device')
export async function logout() {
  const store = createStore('keyval-store', 'keyval')
  await store('readwrite', (os) => {
    os.put(true, 'logout')
    os.delete('device')
    return new Promise<void>((ok, fail) => {
      os.transaction.oncomplete = () => ok()
      os.transaction.onabort = () => fail(Error('Lokales Löschen fehlgeschlagen.'))
    })
  })
  await revoke()
}
export async function revoke() {
  try {
    await api('logout')
  } catch (e) {
    if (!(e instanceof Http && e.status === 401)) throw e
  }
  await del('logout')
}
type Edit = { id: string; value: Value; base: string | null }
export class Book {
  state: State = empty()
  live = ''
  prefs = ''
  view = new Map<string, { rev: string; value: Value }>()
  decoded = new Map<string, Value>()
  status = 'Abgleich läuft'
  notify = () => {}
  stopped = false
  busy = false
  blocked = false
  again = false
  connected = false
  private completing = false
  private serial = Promise.resolve()
  constructor(
    public key: string,
    public meta: Meta,
    public slot: string,
    public local?: Local,
  ) {}
  call(path: string, body: object = {}) {
    return api(path, { pid: this.meta.pid, gen: this.meta.gen, ...body })
  }
  async start(saved?: Device) {
    const [live, prefs] = await stateIDs(this.key, this.meta)
    this.live = live
    this.prefs = prefs
    if (saved && (saved.meta.pid !== this.meta.pid || saved.meta.gen !== this.meta.gen)) {
      if (saved.state.queue.length || saved.state.conflicts.length)
        throw Error('Zuerst offene Änderungen auf dem alten Gerät sichern.')
      saved = undefined
    }
    await this.save(saved?.state ?? empty())
    return this
  }
  get settings() {
    const v = this.view.get(this.prefs)?.value
    return v?.kind === 'prefs' ? v : defaults
  }
  get rows(): Row[] {
    return [...this.view]
      .flatMap(([id, { value: v }]) => (v?.kind === 'entry' ? [{ ...v, id }] : []))
      .sort((a, b) => a.at - b.at)
  }
  rev(id: string) {
    return this.view.get(id)?.rev ?? null
  }
  edit(id: string, value: Value): Edit {
    return { id, value, base: this.rev(id) }
  }
  async unpack(p: Packet) {
    const cache = JSON.stringify([p.id, p.rev, p.box])
    if (this.decoded.has(cache)) return this.decoded.get(cache)!
    const v = validate(await open(this.key, this.meta, 'record', p.id, p.rev, p.box))
    if (
      v &&
      ((p.id === this.live) !== (v.kind === 'entry' && !!v.live) ||
        (p.id === this.prefs) !== (v.kind === 'prefs'))
    )
      throw Error('Zuordnung ungültig.')
    this.decoded.set(cache, v)
    return v
  }
  private async save(s: State) {
    const view = new Map<string, { rev: string; value: Value }>()
    for (const p of [...Object.values(s.server), ...s.queue.flatMap((o) => o.items)])
      view.set(p.id, { rev: p.rev, value: await this.unpack(p) })
    for (const op of s.conflicts) for (const p of op.items) await this.unpack(p)
    if (this.stopped) throw Error('Gesperrt.')
    try {
      await set('device', { state: s, meta: this.meta, local: this.local })
    } catch {
      throw Error('Lokales Speichern fehlgeschlagen. Speicherplatz prüfen und erneut versuchen.')
    }
    this.state = s
    this.view = view
    this.notify()
  }
  private mutate(fn: (s: State) => void | Promise<void>) {
    const p = this.serial.then(async () => {
      const s = structuredClone(this.state)
      await fn(s)
      await this.save(s)
    })
    this.serial = p.catch(() => {})
    return p
  }
  async write(edits: Edit[], resolve?: string) {
    if (this.blocked || (edits.length && this.status.startsWith('Anderer Schlüsselstand')))
      throw Error('Bitte aktuellen Schlüssel verwenden.')
    await this.mutate(async (s) => {
      const items = []
      for (const { id, value, base } of edits) {
        if (base !== this.rev(id))
          throw Error('Inzwischen geändert. Eingaben vergleichen und erneut öffnen.')
        const rev = random(),
          box = await seal(this.key, this.meta, 'record', id, rev, validate(value))
        if (box.data.length > 90000) throw Error('Eintrag zu groß.')
        items.push({ id, base, rev, box })
      }
      if (resolve) s.conflicts = s.conflicts.filter((c) => c.id !== resolve)
      if (items.length) s.queue.push({ id: random(), items })
    })
    void this.sync()
  }
  async finishTimer(now: number) {
    if (
      this.stopped ||
      this.blocked ||
      this.completing ||
      this.status.startsWith('Anderer Schlüsselstand')
    )
      return
    const source = this.view.get(this.live)
    if (source?.value?.kind !== 'entry') return
    const finished = finishIfDue(source.value, now)
    if (!finished) return
    this.completing = true
    try {
      const id = await completionId(this.key, source.rev)
      if (this.stopped || this.rev(this.live) !== source.rev || this.view.has(id)) return
      await this.write([
        { id: this.live, value: null, base: source.rev },
        { id, value: finished, base: null },
      ])
      return id
    } catch (error) {
      if (!this.stopped && this.rev(this.live) === source.rev) throw error
    } finally {
      this.completing = false
    }
  }
  private async automaticCompletion(op: Op) {
    const [state, result] = op.items
    return (
      op.items.length === 2 &&
      state.id === this.live &&
      !!state.base &&
      result.base === null &&
      result.id === (await completionId(this.key, state.base))
    )
  }
  async sync() {
    if (this.busy) {
      this.again = true
      return
    }
    if (
      this.stopped ||
      this.blocked ||
      document.hidden ||
      this.status.startsWith('Anderer Schlüsselstand')
    )
      return
    this.busy = true
    try {
      let superseded: Op | undefined
      while (this.state.queue.length && !this.stopped) {
        const op = this.state.queue[0]
        let conflict = false
        try {
          await this.call('push', { op })
        } catch (err) {
          if (!(err instanceof Http && err.status === 409)) throw err
          // Ein paralleles Ende, eine Pause oder eine Korrektur machen nur
          // die abgeleitete Automatik hinfällig. Manuelle Konflikte bleiben.
          if (await this.automaticCompletion(op)) {
            superseded = op
            break
          }
          conflict = true
        }
        await this.mutate((s) => {
          s.queue.shift()
          if (conflict) s.conflicts.push(op)
          else
            for (const { id, rev, box } of op.items) {
              s.server[id] = { id, rev, box }
              s.seen[rev] = id
            }
        })
      }
      do {
        const after = this.state.cursor
        const r = (await this.call('pull', { after })) as {
          head: number
          items: (Packet & { cursor: number })[]
        }
        if (r.head < after || (!r.items.length && r.head > after))
          throw Error('Stand unvollständig. Erneut prüfen.')
        if (!r.items.length) break
        await this.mutate((s) => {
          for (const p of r.items) {
            if (p.cursor <= s.cursor || p.cursor > r.head) throw Error('Rückschritt beim Abgleich.')
            if (s.seen[p.rev] && s.server[p.id]?.rev !== p.rev)
              throw Error('Eine ältere Fassung wurde erneut angeboten.')
            s.seen[p.rev] = p.id
            s.server[p.id] = p
            s.cursor = p.cursor
          }
        })
        if (this.state.cursor >= r.head) break
      } while (!this.stopped)
      // Bis der gültige Serverstand vollständig vorliegt, bleibt das lokale
      // Ende auch bei einem erneuten Netzabbruch sichtbar und gespeichert.
      if (superseded && !this.stopped) {
        const stale = superseded
        await this.mutate((s) => {
          if (s.server[this.live]?.rev === stale.items[0].base)
            throw Error('Neuerer Timerstand fehlt. Bitte erneut abgleichen.')
          if (s.queue[0]?.id === stale.id) s.queue.shift()
        })
        if (this.state.queue.length) this.again = true
      }
      this.status = 'Abgeglichen'
    } catch (err) {
      this.status =
        err instanceof TypeError || err instanceof DOMException ? 'Offline' : (err as Error).message
    } finally {
      this.busy = false
      this.notify()
      if (this.again) {
        this.again = false
        void this.sync()
      }
    }
  }
  async backup() {
    const payload = {
      values: [...this.view].map(([id, v]) => [id, v.value]),
      pending: this.state.queue.length,
      conflicts: await Promise.all(
        this.state.conflicts.map((o) =>
          Promise.all(o.items.map(async (p) => [p.id, await this.unpack(p)])),
        ),
      ),
    }
    const header = { format: 'Stillzeit/1', meta: this.meta }
    const box = await seal(this.key, this.meta, 'backup', this.meta.pid, '1', payload, header)
    return JSON.stringify({ ...header, box })
  }
  async replace(values: [string, Value][], key: string, m: Meta) {
    if (
      this.busy ||
      this.blocked ||
      this.state.queue.length ||
      this.state.conflicts.length ||
      this.status !== 'Abgeglichen'
    )
      throw Error('Bitte zuerst vollständig abgleichen.')
    this.blocked = true
    try {
      await verify(key, m)
      const batch = random()
      const rotating = this.meta.gen !== m.gen
      const l = this.local
      const nextLocal =
        rotating && l
          ? await protect(key, { meta: m, cred: l.cred, slot: l.slot, targets: [] }, !!l.key)
          : l
      let items: Packet[] = []
      const next = empty()
      async function upload(b: Book) {
        await b.call('stage', { batch, items })
        items = []
      }
      for (const [id, value] of values) {
        const rev = random(),
          box = await seal(key, m, 'record', id, rev, validate(value))
        await open(key, m, 'record', id, rev, box)
        const packet = { id, rev, box }
        if (items.length >= 40 || JSON.stringify(items).length + box.data.length > 115000)
          await upload(this)
        items.push(packet)
        next.server[id] = packet
        next.seen[rev] = id
      }
      if (items.length) await upload(this)
      if (this.stopped) throw Error('Gesperrt.')
      await login(false, true)
      if (this.stopped) throw Error('Gesperrt.')
      await this.call('commit', { batch, meta: m, head: this.state.cursor, count: values.length })
      this.stopped = true
      next.cursor = this.state.cursor + values.length
      try {
        await set('device', { state: next, meta: m, local: nextLocal })
      } catch {
        location.reload()
      }
    } finally {
      this.blocked = false
    }
  }
}
export async function preview(text: string, code: string, target: Book) {
  const { box, ...header } = JSON.parse(text)
  if (header.format !== 'Stillzeit/1') throw Error('Unbekanntes Format.')
  const m = header.meta,
    key = await recover(code, m)
  const body = await open(key, m, 'backup', m.pid, '1', box, header)
  if (body.conflicts.length) throw Error('Sicherung enthält ungelöste Konflikte.')
  const values: [string, Value][] = []
  const ids = new Set<string>()
  for (const [id, v] of body.values) {
    if (!/^[\w-]{43}$/.test(id) || ids.has(id)) throw Error('Ungültige Kennung.')
    ids.add(id)
    const value = validate(v)
    if (!value) continue
    const dest = value.kind === 'prefs' ? target.prefs : value.live ? target.live : id
    if (values.some(([i]) => dest === i)) throw Error('Doppelte Kennung.')
    values.push([dest, value])
  }
  return { values, pending: body.pending, gen: m.gen }
}
