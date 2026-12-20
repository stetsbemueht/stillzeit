import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Nur den öffentlichen Start und den Anmeldebeginn prüfen. Keine Registrierung.
const { vars } = JSON.parse(readFileSync('wrangler.production.jsonc', 'utf8'))
assert.match(vars.RP, /^stillzeit\.[a-z0-9-]+\.workers\.dev$/)
assert.equal(vars.ORIGIN, 'https://' + vars.RP)
const browser = await chromium.launch()
try {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: 'de-DE' })
  const page = await context.newPage()
  const response = await page.goto(vars.ORIGIN, { waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200)
  assert.match(response.headers()['content-security-policy'] || '', /frame-ancestors 'none'/)
  await page.getByRole('button', { name: 'Mit Passkey anmelden' }).waitFor({ timeout: 10000 })
  console.log('Anmeldeseite und CSP OK')
  const result = await page.evaluate(async () => {
    const post = (name) =>
      fetch('/api/' + name, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
    const info = await post('info')
    const pull = await post('pull')
    const login = await post('login')
    const options = await login.json()
    return {
      info: info.status,
      pull: pull.status,
      login: login.status,
      noStore: [info, pull, login].every((r) => r.headers.get('cache-control') === 'no-store'),
      rpId: options.rpId,
      verification: options.userVerification,
      challenge: typeof options.challenge === 'string' && options.challenge.length >= 32,
    }
  })
  assert.deepEqual(result, {
    info: 401,
    pull: 401,
    login: 200,
    noStore: true,
    rpId: vars.RP,
    verification: 'required',
    challenge: true,
  })
  console.log('Geschützte API, Cache-Control und Passkey-Optionen OK')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 18000 })
  const paths = await page.evaluate(async () =>
    (
      await Promise.all(
        (await caches.keys()).map(async (key) =>
          (await (await caches.open(key)).keys()).map((r) => new URL(r.url).pathname),
        ),
      )
    ).flat(),
  )
  assert.ok(paths.includes('/') && paths.includes('/manifest.webmanifest'))
  assert.ok(paths.every((path) => !path.startsWith('/api')))
  await context.setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Zugang einrichten' }).waitFor({ timeout: 10000 })
  console.log('Service Worker und Offline-Start OK')
} finally {
  await browser.close()
}
