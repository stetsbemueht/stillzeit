import { test, expect, type Page } from '@playwright/test'
import { globSync } from 'node:fs'
import { randomBytes, createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const origin = 'http://localhost:8788'
function post(page: Page, path: string, data: unknown = {}) {
  return page
    .context()
    .request.post(origin + '/api/' + path, {
      headers: { origin, 'Content-Type': 'application/json' },
      data,
    })
}
test('Zwei unabhängige Challenges, ein Zugang und widerrufbare Sitzung', async ({ browser }) => {
  const db = new DatabaseSync(
    globSync('.wrangler/e2e/v3/d1/*/*.sqlite').find((s) => !s.endsWith('metadata.sqlite'))!,
  )
  db.exec('DELETE FROM limits')
  const code = randomBytes(16).toString('hex').toUpperCase()
  db.prepare("UPDATE slots SET cred=NULL,pub=NULL,counter=0,invite=?,until=? WHERE slot='A'").run(
    createHash('sha256').update(code).digest('base64url'),
    Date.now() + 900000,
  )
  const attempts = await Promise.all(
    [0, 1].map(async () => {
      const p = await browser.newPage()
      const c = await p.context().newCDPSession(p)
      await c.send('WebAuthn.enable')
      const { authenticatorId } = await c.send('WebAuthn.addVirtualAuthenticator', {
        options: {
          protocol: 'ctap2',
          transport: 'internal',
          hasResidentKey: true,
          hasUserVerification: true,
          isUserVerified: true,
          automaticPresenceSimulation: true,
        },
      })
      await p.goto(origin)
      const options = await (await post(p, 'register', { code })).json()
      expect(options.authenticatorSelection.userVerification).toBe('required')
      const response = await p.evaluate(async (o) => {
        const k = (await navigator.credentials.create({
          publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(o),
        })) as PublicKeyCredential
        return k.toJSON()
      }, options)
      return { p, response, c, authenticatorId }
    }),
  )
  const results = await Promise.all(
    attempts.map(({ p, response }) => post(p, 'registered', { response })),
  )
  expect(results.map((x) => x.status()).sort()).toEqual([200, 403])
  const { p, response, c, authenticatorId } = attempts[results.findIndex((r) => r.ok())]
  expect((await post(p, 'registered', { response })).status()).toBe(403)
  expect((await post(p, 'info')).status()).toBe(401)
  async function assertion(uv = true) {
    const opts = await (await post(p, 'login')).json()
    if (!uv) opts.userVerification = 'discouraged'
    return p.evaluate(async (o) => {
      const k = (await navigator.credentials.get({
        publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(o),
      })) as PublicKeyCredential
      return k.toJSON()
    }, opts)
  }
  const unknown = await assertion()
  expect((await post(p, 'signed', { response: { ...unknown, id: 'unknown' } })).status()).toBe(403)
  const expired = await assertion()
  db.exec('UPDATE challenges SET expires=0')
  expect((await post(p, 'signed', { response: expired })).status()).toBe(403)
  await c.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false })
  const noUV = await assertion(false)
  await c.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: true })
  expect([400, 403]).toContain((await post(p, 'signed', { response: noUV })).status())
  const signed = await assertion()
  const ok = await post(p, 'signed', { response: signed, private: true })
  expect(ok.status()).toBe(200)
  expect(ok.headers()['cache-control']).toBe('no-store')
  expect(ok.headers()['set-cookie']).toMatch(
    /^__Host-stillzeit=.*Secure; HttpOnly; SameSite=Strict; Max-Age=2592000/,
  )
  expect((await post(p, 'signed', { response: signed })).status()).toBe(403)
  expect((await post(p, 'info')).status()).toBe(200)
  expect((await post(p, 'unbekannt')).status()).toBe(404)
  db.exec("UPDATE slots SET cred=NULL,pub=NULL,counter=0 WHERE slot='A'")
  expect((await post(p, 'info')).status()).toBe(401)
  db.close()
  await Promise.all(attempts.map((x) => x.p.context().close()))
})
