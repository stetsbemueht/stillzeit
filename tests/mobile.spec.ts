import { expect, test, type Page, type Browser } from '@playwright/test'
import { DatabaseSync } from 'node:sqlite'
import { globSync, readFileSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'

const origin = 'http://localhost:8788'
function fixture() {
  const path = globSync('.wrangler/e2e/v3/d1/*/*.sqlite').find((s) => !s.endsWith('metadata.sqlite'))
  if (!path) throw Error('Testmigration fehlt')
  return new DatabaseSync(path)
}
function invite(db: DatabaseSync, slot: string, ms = 900000) {
  const code = randomBytes(16).toString('hex').toUpperCase()
  db.prepare('UPDATE slots SET cred=NULL,pub=NULL,counter=0,invite=?,until=? WHERE slot=?').run(
    createHash('sha256').update(code).digest('base64url'),
    Date.now() + ms,
    slot,
  )
  return code
}
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click({ timeout: 8000 })
const visible = (p: Page, name: string) => expect(p.getByText(name, { exact: true }).first()).toBeVisible()
const sync = async (p: Page) => {
  await p.evaluate(() => window.dispatchEvent(new Event('online')))
}
const requests: string[] = [],
  logs: string[] = []
async function status(p: Page, path: string, data: unknown) {
  return p.evaluate(
    async ({ path, data }) =>
      (
        await fetch('/api/' + path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        })
      ).status,
    { path, data },
  )
}
async function phone(browser: Browser, code: string, prf = false) {
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 740 },
    baseURL: origin,
    locale: 'de-DE',
  })
  const p = await ctx.newPage()
  const cdp = await ctx.newCDPSession(p)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      ctap2Version: 'ctap2_1',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
      hasPrf: prf,
    },
  })
  p.on('dialog', (d) => d.accept())
  p.on('pageerror', (err) => console.log('Browserfehler', err.message))
  p.on('console', (msg) => logs.push(msg.text()))
  p.on('request', (r) => requests.push(r.url() + ' ' + (r.postData() ?? '')))
  p.on('response', (r) => {
    if (r.status() >= 400 && r.url().includes('/api/')) console.log(r.url().split('/').pop(), r.status())
  })
  await p.goto('/')
  await click(p, 'Zugang einrichten')
  await p.getByLabel('Code eingeben').fill(code)
  await click(p, 'Passkey erstellen')
  return p
}
async function emergency(a: Page) {
  await expect(a.locator('code')).toHaveText(/^[A-F0-9]{4}(-[A-F0-9]{4}){16}$/)
  const secret = await a.locator('code').innerText({ timeout: 8000 })
  await a.getByLabel(/Zur Kontrolle/).fill(secret.slice(0, 9))
  await click(a, 'Gesichert und bestätigen')
  return secret
}
async function local(p: Page) {
  return p.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => {
      const r = indexedDB.open('keyval-store')
      r.onsuccess = () => ok(r.result)
    })
    return new Promise<string>((ok) => {
      const r = db.transaction('keyval').objectStore('keyval').getAll()
      r.onsuccess = () => ok(JSON.stringify(r.result))
    })
  })
}
test('Passkey nach Gerätefehler erneut auswählen und Zeiten ohne Aufsummieren korrigieren', async ({
  browser,
}) => {
  const db = fixture()
  db.exec(
    'DELETE FROM records;DELETE FROM vault;DELETE FROM receipts;DELETE FROM limits;DELETE FROM challenges;DELETE FROM stage;',
  )
  const a = await phone(browser, invite(db, 'A'))
  await emergency(a)
  await click(a, 'Diesem Gerät vertrauen')
  await visible(a, 'Abgeglichen')
  const b = await phone(browser, invite(db, 'B'))
  await visible(b, 'Freigabe erforderlich')
  await b.context().clearCookies()
  await b.reload()
  await visible(b, 'Mit Passkey anmelden')
  const challenges: string[] = []
  b.on('response', async (res) => {
    if (res.url() === origin + '/api/login') challenges.push((await res.json()).challenge)
  })
  await b.evaluate(() => {
    const get = navigator.credentials.get.bind(navigator.credentials)
    navigator.credentials.get = async (options) => {
      if (options?.mediation !== 'required') throw new DOMException('Unknown error', 'UnknownError')
      return get(options)
    }
  })
  await click(b, 'Mit Passkey anmelden')
  await expect(b.getByRole('alert')).toContainText('Gerät konnte den Passkey nicht öffnen')
  await visible(b, 'Passkey auf diesem Gerät verwenden')
  await b.screenshot({ path: 'test-results/login-retry.png' })
  await click(b, 'Passkey auf diesem Gerät verwenden')
  await visible(b, 'Freigabe erforderlich')
  expect(new Set(challenges).size).toBe(2)
  await b.context().clearCookies()
  await b.reload()
  await visible(b, 'Mit Passkey anmelden')
  // Ein alter, im Passwortmanager verbliebener Passkey hat eine andere Credential-ID.
  await b.route(
    '**/api/signed',
    async (route) => {
      const body = route.request().postDataJSON()
      body.response.id = 'veraltete-testkennung'
      await route.continue({ postData: JSON.stringify(body) })
    },
    { times: 1 },
  )
  await click(b, 'Mit Passkey anmelden')
  await expect(b.getByRole('alert')).toContainText('Der Server konnte den Passkey nicht bestätigen')
  await click(b, 'Passkey auf diesem Gerät verwenden')
  await visible(b, 'Freigabe erforderlich')
  await b.context().close()

  await a.clock.setFixedTime(new Date('2026-04-02T00:03:25+02:00'))
  await click(a, 'Eintrag')
  const input = a.getByLabel('Zeitpunkt')
  const select = (name: string) =>
    a.getByRole('group', { name: 'Zeit auswählen' }).getByText(name, { exact: true }).click()
  await select('Vor 5 Min.')
  await expect(input).toHaveValue('2026-04-01T23:58:25')
  await select('Vor 10 Min.')
  await select('Vor 10 Min.')
  await expect(input).toHaveValue('2026-04-01T23:53:25')
  await a.screenshot({ path: 'test-results/shortcuts.png' })
  await select('Jetzt')
  await expect(input).toHaveValue('2026-04-02T00:03:25')
  await input.fill('2026-04-01T09:00:25')
  await select('−5 Min.')
  await select('−10 Min.')
  await expect(input).toHaveValue('2026-04-01T08:50:25')
  await click(a, 'Links')
  await click(a, 'Speichern')
  await a.locator('.recent').first().click()
  await select('−10 Min.')
  await expect(input).toHaveValue('2026-04-01T08:40:25')
  await select('Original')
  await expect(input).toHaveValue('2026-04-01T08:50:25')
  await click(a, 'Schließen')
  await visible(a, 'Abgeglichen')
  await click(a, 'Protokoll')
  const mode = a.getByLabel('Zeitraum', { exact: true })
  const date = a.getByLabel('Datum wählen', { exact: true })
  await expect(mode).toHaveValue('Kalendertag')
  await expect(date).toHaveValue('2026-04-02')
  await visible(a, 'Noch keine Einträge')
  await click(a, 'Zurückblättern')
  await expect(date).toHaveValue('2026-04-01')
  await expect(a.locator('button.line')).toHaveCount(1)
  await click(a, 'Aktuell')
  await expect(date).toHaveValue('2026-04-02')
  await mode.selectOption('Letzte 7 Tage')
  await visible(a, '27.03.2026 – 02.04.2026')
  await expect(a.locator('.stats b').first()).toHaveText('1×')
  await click(a, 'Zurückblättern')
  await visible(a, '20.03.2026 – 26.03.2026')
  await visible(a, 'Noch keine Einträge')
  await click(a, 'Weiterblättern')
  await a.getByLabel('Enddatum wählen').fill('2026-04-07')
  await visible(a, '01.04.2026 – 07.04.2026')
  await expect(a.locator('button.line')).toHaveCount(1)
  await click(a, 'Aktuell')
  await visible(a, '27.03.2026 – 02.04.2026')
  await click(a, 'Protokoll')
  await expect(mode).toHaveValue('Kalendertag')
  await expect(date).toHaveValue('2026-04-02')
  await visible(a, 'Noch keine Einträge')
  await mode.selectOption('Letzte 7 Tage')
  await click(a, 'Jetzt')
  await click(a, 'Protokoll')
  await expect(mode).toHaveValue('Kalendertag')
  // Ein neuer Worker muss trotz geöffneter App übernehmen, ohne den Entwurf zu verwerfen.
  await a.waitForFunction(() => !!navigator.serviceWorker.controller)
  await click(a, 'Jetzt')
  await click(a, 'Eintrag')
  await input.fill('2026-04-01T10:20:00')
  await a.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js?update-test')
  })
  await a.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith('?update-test'))
  await expect(input).toHaveValue('2026-04-01T10:20')
  await click(a, 'Schließen')
  await click(a, 'Neue Version laden')
  await click(a, 'Lokal entsperren')
  await visible(a, 'Abgeglichen')
  await click(a, 'Protokoll')
  await expect(mode).toHaveValue('Kalendertag')
  await expect(date).toHaveValue('2026-04-02')
  await click(a, 'Zurückblättern')
  await expect(a.locator('button.line')).toHaveCount(1)
  await a.context().close()
  db.close()
})
test('Gewicht und Stilltimer im Wochenprotokoll und Druck', async ({ browser }) => {
  const db = fixture()
  db.exec(
    'DELETE FROM records;DELETE FROM vault;DELETE FROM receipts;DELETE FROM limits;DELETE FROM challenges;DELETE FROM stage;',
  )
  const a = await phone(browser, invite(db, 'A'))
  await emergency(a)
  await click(a, 'Diesem Gerät vertrauen')
  await visible(a, 'Abgeglichen')
  const at = (min: number) => new Date(Date.parse('2026-04-04T10:00:00+02:00') + min * 60000)
  await a.clock.setFixedTime(at(0))
  await click(a, 'Mehr')
  await a.getByText('Bezugszeit und Optionen').click()
  await a.getByLabel('Geburtsgewicht (g)').fill('3200')
  await click(a, 'Einstellungen speichern')
  await visible(a, 'Abgeglichen')
  await click(a, 'Protokoll')
  await visible(a, 'Geburtsgewicht 3200 g')
  await expect(a.getByText('Bezug offen', { exact: false })).toHaveCount(0)
  const latest = a.locator('.latest-weight')
  await expect(latest).toHaveCount(0)
  for (const [time, weight] of [
    ['08:00', '3250'],
    ['09:30', '3285'],
  ]) {
    await click(a, '+ Gewicht ergänzen')
    await a.getByLabel('Zeitpunkt').fill('2026-04-04T' + time)
    await a.getByLabel('Gewicht (g)').fill(weight)
    await click(a, 'Speichern')
    await expect(latest).toContainText(weight + ' g')
    await visible(a, 'Abgeglichen')
  }
  await expect(latest).toContainText('+35 g zur vorigen Messung')
  await expect(a.locator('.weight-reading')).toHaveCount(2)
  await a.locator('.weight-reading').first().click()
  await expect(a.getByLabel('Gewicht (g)')).toHaveValue('3250')
  await click(a, 'Schließen')
  await click(a, 'Jetzt')
  await click(a, 'Links starten')
  await visible(a, 'Beenden')
  await a.clock.setFixedTime(at(3.5))
  await click(a, 'Protokoll')
  await a.getByLabel('Zeitraum', { exact: true }).selectOption('Letzte 7 Tage')
  const timer = a.locator('.protocol-timer')
  await expect(timer).toContainText('Läuft · Links')
  await expect(timer).toContainText('03:30')
  await a.screenshot({ path: 'test-results/weight-timer.png' })
  await a.locator('.line.titles').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await a.screenshot({ path: 'test-results/weight-rows.png' })
  await click(a, 'Druckansicht')
  await a.emulateMedia({ media: 'print' })
  await a.setViewportSize({ width: 733, height: 1060 })
  await expect(a.locator('.paper').getByText('Geburtsgewicht 3200 g', { exact: true })).toHaveCount(4)
  await expect(a.locator('.paper td').filter({ hasText: '3285 g' })).toHaveCount(1)
  await expect(a.locator('.paper td').filter({ hasText: 'läuft L' })).toHaveCount(1)
  await a.screenshot({ path: 'test-results/weight-print.png' })
  await a.emulateMedia({ media: 'screen' })
  await a.setViewportSize({ width: 360, height: 740 })
  await click(a, 'Schließen')
  await click(a, 'Zurückblättern')
  await expect(latest).toHaveCount(0)
  await timer.click()
  await click(a, 'Pause')
  await visible(a, 'Fortsetzen')
  await a.clock.setFixedTime(at(7))
  await click(a, 'Mehr')
  await a.getByLabel('Größere Schrift').check()
  await click(a, 'Nachtmodus')
  await click(a, 'Protokoll')
  await expect(timer).toContainText('Pausiert · Links')
  await expect(timer).toContainText('03:30')
  await expect(a.locator('.live-status')).toHaveText('Pausiert · Links · 03:30 aktiv')
  await a.locator('.line.titles').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await a.screenshot({ path: 'test-results/weight-dark.png' })
  expect(await a.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await click(a, 'Mehr')
  await a.getByText('Bezugszeit und Optionen').click()
  await a.getByLabel('Geburtszeit oder Start').fill('2026-04-01T14:30')
  await click(a, 'Einstellungen speichern')
  await visible(a, 'Abgeglichen')
  await click(a, 'Protokoll')
  await visible(a, 'Bezug 01.04.26 14:30 · Geburt 3200 g')
  await a.context().close()
  db.close()
})
test('Auto-Stopp bei zehn aktiven Minuten, Offline-Neustart und parallelem Abschluss', async ({
  browser,
}) => {
  const db = fixture()
  db.exec(
    'DELETE FROM records;DELETE FROM vault;DELETE FROM receipts;DELETE FROM limits;DELETE FROM challenges;DELETE FROM stage;',
  )
  const a = await phone(browser, invite(db, 'A'))
  const secret = await emergency(a)
  await click(a, 'Diesem Gerät vertrauen')
  await visible(a, 'Abgeglichen')
  const b = await phone(browser, invite(db, 'B'))
  await visible(b, 'Freigabe erforderlich')
  await b.getByLabel('Code eingeben').fill(secret)
  await click(b, 'Wiederherstellen')
  await click(b, 'Diesem Gerät vertrauen')
  await visible(b, 'Abgeglichen')
  const at = (min: number) => new Date(Date.parse('2026-04-04T10:00:12+02:00') + min * 60000)
  await a.clock.setFixedTime(at(0))
  await b.clock.setFixedTime(at(0))
  await click(a, 'Links starten')
  await visible(a, 'Beenden')
  await a.clock.setFixedTime(at(4))
  await click(a, 'Wechseln')
  await visible(a, 'Stillen · Rechts')
  await a.clock.setFixedTime(at(6))
  await click(a, 'Pause')
  await visible(a, 'Fortsetzen')
  await a.clock.setFixedTime(at(12))
  await visible(a, '06:00')
  await click(a, 'Fortsetzen')
  await visible(a, 'Beenden')
  await visible(a, 'Abgeglichen')
  await b.clock.setFixedTime(at(12))
  await sync(b)
  await visible(b, 'Stillen · Rechts')
  await b.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await b.context().setOffline(true)
  await click(b, 'Datenschutz')
  await click(b, 'Jetzt sperren')
  await visible(b, 'Lokal entsperren')
  await a.clock.setFixedTime(at(16 - 1 / 60))
  await visible(a, '09:59')
  await a.screenshot({ path: 'test-results/auto-stop.png' })
  await click(a, 'Protokoll')
  await a.clock.setFixedTime(at(16))
  await expect(a.locator('button.line')).toHaveCount(1)
  await expect(a.locator('button.line')).not.toContainText('Timer')
  await expect(a.locator('.protocol-timer, .live-status')).toHaveCount(0)
  await expect(a.getByText(/L 4 \/ R 6 Min/)).toBeVisible()
  await visible(a, 'Abgeglichen')
  await b.clock.setFixedTime(at(45))
  await b.reload()
  await click(b, 'Lokal entsperren')
  await visible(b, 'Links starten')
  await expect(b.locator('.recent')).toHaveCount(1)
  await expect(b.locator('.recent')).toContainText('10 Min.')
  await expect(b.getByRole('status')).toContainText('1 Änderung offen')
  await b.context().setOffline(false)
  await sync(b)
  await visible(b, 'Abgeglichen')
  await expect(b.locator('.recent')).toHaveCount(1)
  await expect(b.getByText('Konflikt prüfen')).toHaveCount(0)
  await b.locator('.recent').click()
  await expect(b.getByLabel('Ende', { exact: true }).last()).toHaveValue('2026-04-04T10:16:12')
  await b.getByLabel('Ende', { exact: true }).last().fill('2026-04-04T10:17:12')
  await click(b, 'Speichern')
  await expect(b.locator('.recent')).toContainText('11 Min.')
  await visible(b, 'Abgeglichen')
  await sync(a)
  await expect(a.getByText(/L 4 \/ R 7 Min/)).toBeVisible()
  await expect(a.locator('button.line')).toHaveCount(1)
  await a.context().close()
  await b.context().close()
  db.close()
})
test('Zugang und Abgleich mit zwei Handys', async ({ browser, request }) => {
  const db = fixture()
  db.exec(
    'DELETE FROM records;DELETE FROM vault;DELETE FROM receipts;DELETE FROM limits;DELETE FROM challenges;DELETE FROM stage;',
  )
  const post = (path: string, data: object = {}, source = origin) =>
    request.post('/api/' + path, { headers: { origin: source }, data })
  expect((await post('info')).status()).toBe(401)
  expect((await post('login', {}, 'https://example.org')).status()).toBe(403)
  expect((await post('register', { code: invite(db, 'A', -1) })).status()).toBe(403)
  const first = invite(db, 'A'),
    a = await phone(browser, first)
  const secret = await emergency(a)
  await click(a, 'Passkey mit PRF testen')
  await expect(a.getByRole('alert')).toBeVisible()
  await click(a, 'OK')
  await click(a, 'Diesem Gerät vertrauen')
  await visible(a, 'Abgeglichen')
  expect((await post('register', { code: first })).status()).toBe(403)
  await click(a, 'Links starten')
  await visible(a, 'Beenden')
  await a.screenshot({ path: 'test-results/day.png' })
  await click(a, 'Nachtmodus')
  await a.screenshot({ path: 'test-results/night.png' })
  await a.reload()
  await click(a, 'Lokal entsperren')
  await visible(a, 'Beenden')
  const b = await phone(browser, invite(db, 'B'), true)
  await visible(b, 'Freigabe erforderlich')
  await expect(b.getByText('Beenden')).toHaveCount(0)
  await click(a, 'Datenschutz')
  await click(a, 'Handy verbinden')
  await click(a, 'QR-Code anzeigen')
  await a.locator('summary').click({ timeout: 8000 })
  const transfer = await a.locator('code').innerText()
  await b.getByLabel('Code eingeben').fill(transfer)
  const [, pid, gen, , id] = transfer.split('.')
  const delivery = { id, pid, gen: +gen }
  expect(await status(a, 'take', delivery)).toBe(403)
  await click(b, 'Freigabecode prüfen')
  await click(b, 'Passkey mit PRF testen')
  expect(await status(b, 'take', delivery)).toBe(403)
  await visible(b, 'Beenden')
  await click(b, 'Windel')
  await click(b, 'Beides')
  await visible(b, 'Stuhl · Urin')
  await click(b, 'Beenden')
  await click(a, 'Jetzt')
  await expect
    .poll(async () => {
      await sync(a)
      return a.getByText('Links starten').count()
    })
    .toBe(1)
  await visible(a, 'Stuhl · Urin')
  await b.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await b.context().setOffline(true)
  await b.reload()
  await click(b, 'Lokal entsperren')
  await click(b, 'Eintrag')
  const marker = 'TESTVERTRAULICH-9284'
  await b.getByLabel('Notiz').fill(marker)
  await click(b, 'Speichern')
  await visible(b, marker)
  expect(await local(b)).not.toContain(marker)
  db.prepare("UPDATE sessions SET expires=0 WHERE slot='B'").run()
  await b.context().setOffline(false)
  await sync(b)
  await click(b, 'Mit Passkey anmelden')
  await visible(b, 'Abgeglichen')
  await sync(a)
  await visible(a, marker)
  for (const x of [marker, secret, transfer.split('.').at(-1)!, '"prf"']) {
    for (const source of [
      requests.join(''),
      logs.join(''),
      JSON.stringify(db.prepare('SELECT * FROM records').all()),
      await local(a),
    ])
      expect(source.includes(x)).toBe(false)
  }
  const repeated = JSON.parse(
    requests
      .filter((x) => x.startsWith(origin + '/api/push '))
      .at(-1)!
      .slice((origin + '/api/push ').length),
  )
  const head = () => db.prepare('SELECT head FROM vault').get()?.head
  const prev = head()
  expect(await status(b, 'push', repeated)).toBe(200)
  expect(head()).toBe(prev)
  const cached = await b.evaluate(async () =>
    Promise.all(
      (await caches.keys()).map(async (key) => (await (await caches.open(key)).keys()).map((r) => r.url)),
    ),
  )
  expect(cached.flat().every((url) => !url.includes('/api/'))).toBe(true)
  expect(cached.flat().length).toBeGreaterThan(6)
  await b.context().setOffline(true)
  await a.getByText(marker, { exact: true }).click()
  await click(a, 'Löschen')
  await visible(a, 'Abgeglichen')
  await b.getByText(marker, { exact: true }).click()
  await b.getByLabel('Notiz').fill(marker + 'B')
  await click(b, 'Speichern')
  await visible(b, marker + 'B')
  await b.context().setOffline(false)
  await sync(b)
  await click(b, 'Gemeinsamen Stand behalten')
  await expect(b.getByText(marker + 'B')).toHaveCount(0)
  await b.context().setOffline(true)
  await click(a, 'Links starten')
  await click(b, 'Rechts starten')
  await visible(a, 'Beenden')
  await visible(b, 'Beenden')
  await visible(a, 'Abgeglichen')
  await b.context().setOffline(false)
  await sync(b)
  await click(b, 'Gemeinsamen Stand behalten')
  await visible(b, 'Stillen · Links')
  await a.waitForTimeout(510)
  await click(a, 'Beenden')
  await visible(a, 'Links starten')
  for (let i = 0; i < 14; i++) {
    await click(a, 'Windel')
    await click(a, 'Nass')
  }
  await visible(a, 'Abgeglichen')
  await click(a, 'Protokoll')
  expect(await a.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await a.screenshot({ path: 'test-results/protocol.png' })
  await a.getByLabel('Zeitraum', { exact: true }).selectOption('Letzte 7 Tage')
  await click(a, 'Druckansicht')
  await a.setViewportSize({ width: 733, height: 1060 })
  await a.emulateMedia({ media: 'print' })
  await a.screenshot({ path: 'test-results/paper.png' })
  await expect(a.locator('.paper section')).toHaveCount(5)
  const pdf = await a.pdf({ path: 'test-results/bogen.pdf', preferCSSPageSize: true })
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length).toBe(2)
  await a.emulateMedia({ media: 'screen' })
  await a.getByLabel('Anzahl Bögen').selectOption('7')
  await expect(a.locator('.paper section')).toHaveCount(8)
  await expect(a.locator('.paper article')).toHaveCount(2)
  await a.getByLabel('Anzahl Bögen').selectOption('1')
  const single = await a.pdf({ path: 'test-results/einzel.pdf', preferCSSPageSize: true })
  expect(single.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length).toBe(2)
  await a.setViewportSize({ width: 360, height: 740 })
  await click(a, 'Schließen')
  // Nach dem schnellen Wechsel aus der Druckansicht kann „Rückgängig“
  // noch über den unteren Aktionen im Datenschutzbereich liegen.
  await expect(a.locator('.toast')).toHaveCount(0, { timeout: 15000 })
  await click(a, 'Datenschutz')
  const download = a.waitForEvent('download')
  await click(a, 'Verschlüsselte Sicherung erstellen')
  const file = readFileSync(await (await download).path(), 'utf8')
  for (const s of [secret, marker, 'cred', 'sessions']) expect(file.includes(s)).toBe(false)
  await click(a, 'Schlüssel wechseln')
  await a
    .getByRole('button', { name: 'Abbrechen', exact: true })
    .evaluate((button) => button.scrollIntoView({ block: 'center' }))
  await click(a, 'Abbrechen')
  expect(head()).toBeGreaterThan(0)
  await click(a, 'Schlüssel wechseln')
  const second = await emergency(a)
  await visible(a, 'Lokal entsperren')
  await click(a, 'Lokal entsperren')
  await visible(a, 'Abgeglichen')
  await sync(b)
  await expect(b.getByText(/Anderer Schlüsselstand/)).toBeVisible()
  const c = await phone(browser, invite(db, 'B'))
  await visible(c, 'Freigabe erforderlich')
  await c.getByLabel('Code eingeben').fill(secret)
  await click(c, 'Wiederherstellen')
  await expect(c.getByRole('alert')).toBeVisible()
  await click(c, 'OK')
  await c.getByLabel('Code eingeben').fill(second)
  await click(c, 'Wiederherstellen')
  await click(c, 'Nur vorübergehend entsperren')
  await visible(c, 'Abgeglichen')
  await click(c, 'Protokoll')
  await expect(c.locator('.line:not(.titles)')).toHaveCount(17)
  await a.context().close()
  await b.context().close()
  await c.context().close()
  db.exec('DELETE FROM vault; DELETE FROM records; DELETE FROM receipts; DELETE FROM limits')
  const d = await phone(browser, invite(db, 'A'))
  await emergency(d)
  await click(d, 'Diesem Gerät vertrauen')
  await visible(d, 'Abgeglichen')
  await click(d, 'Datenschutz')
  const credentials = () => JSON.stringify(db.prepare('SELECT slot,cred,uid FROM slots').all())
  const before = credentials()
  await d.locator('summary').click()
  const load = async (text: string) =>
    d.locator('input[type=file]').setInputFiles({
      name: 'backup.stillzeit',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from(text),
    })
  const bad = JSON.parse(file)
  bad.box.data = 'AA' + bad.box.data
  await load(JSON.stringify(bad))
  await d.getByLabel('Notfallschlüssel der Datei').fill(secret)
  await click(d, 'Lokal prüfen')
  await click(d, 'OK')
  expect(head()).toBe(0)
  await load(file)
  await click(d, 'Lokal prüfen')
  await click(d, 'Import bestätigen')
  await click(d, 'Lokal entsperren')
  await visible(d, 'Abgeglichen')
  await click(d, 'Protokoll')
  await expect(d.locator('.line:not(.titles)')).toHaveCount(17)
  expect(credentials()).toBe(before)
  await click(d, 'Datenschutz')
  await d.context().setOffline(true)
  await click(d, 'Abmelden')
  await expect(d.getByText(/Widerruf steht aus/)).toBeVisible()
  expect(await local(d)).toBe('[true]')
  await d.context().setOffline(false)
  await click(d, 'Erneut versuchen')
  await visible(d, 'Mit Passkey anmelden')
  await d.context().close()
  db.close()
})
