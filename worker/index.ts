import type { D1Database } from '@cloudflare/workers-types'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server'
import { z } from 'zod'
import { hash, bytes, encode, decode, random } from '../src/wire'

type Env = { DB: D1Database; RP: string; ORIGIN: string; DAYS: string }
type Slot = { slot: string; uid: string; cred: string; pub: string; counter: number }
type Challenge = { challenge: string; invite: string }
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const box = z.strictObject({
  iv: z.string().regex(/^[A-Za-z0-9_-]{16}$/),
  salt: token,
  data: z
    .string()
    .min(22)
    .max(90000)
    .regex(/^[A-Za-z0-9_-]+$/),
})
const packet = z.strictObject({ id: token, rev: token, box })
const meta = z.strictObject({ pid: token, gen: z.int().positive(), wrap: box, check: box })
const json = JSON.stringify
function reply(data: unknown = {}, status = 200, cookie?: string) {
  const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  if (cookie) headers.set('Set-Cookie', cookie)
  return Response.json(data, { status, headers })
}
function fail(status = 400): never {
  throw reply({ error: 'Anfrage abgelehnt' }, status)
}
const cookie = (key: string, value: string, age: number) =>
  '__Host-' + key + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + age
export function configured(e: Env) {
  return (
    !!e.DB &&
    Number.isInteger(+e.DAYS) &&
    +e.DAYS > 0 &&
    +e.DAYS <= 30 &&
    ((e.RP === 'localhost' && ['http://localhost:8787', 'http://localhost:8788'].includes(e.ORIGIN)) ||
      (/^stillzeit\.[a-z0-9-]+\.workers\.dev$/.test(e.RP) && e.ORIGIN === 'https://' + e.RP))
  )
}
async function handle(req: Request, e: Env) {
  const url = new URL(req.url),
    path = url.pathname.slice(5),
    db = e.DB
  if (!configured(e)) fail(503)
  if (
    req.method !== 'POST' ||
    req.headers.get('Origin') !== e.ORIGIN ||
    url.origin !== e.ORIGIN ||
    url.search ||
    req.headers.get('content-type') !== 'application/json'
  )
    fail(403)
  const limit = 128000
  if (Number(req.headers.get('Content-Length')) > limit) fail(413)
  const reader = req.body?.getReader()
  if (!reader) fail()
  let n = 0
  const buf = new Uint8Array(limit)
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (n + value.length > limit) fail(413)
    buf.set(value, n)
    n += value.length
  }
  const b = JSON.parse(new TextDecoder().decode(buf.subarray(0, n)))
  const sql = (q: string, ...args: unknown[]) => db.prepare(q).bind(...args)
  const now = Date.now(),
    rpID = e.RP
  const read = (name: string) =>
    req.headers
      .get('cookie')
      ?.split(/;\s*/)
      .find((x) => x.startsWith('__Host-' + name + '='))
      ?.split('=')[1] || ''
  const sid = await hash(read('stillzeit'))
  const session = await sql(
    'SELECT s.slot,s.fresh,t.cred FROM sessions s JOIN slots t USING(slot) WHERE s.id=? AND s.expires>? AND t.cred IS NOT NULL',
    sid,
    now,
  ).first<{ slot: string; fresh: number; cred: string }>()
  if (path === 'logout') {
    await sql('DELETE FROM sessions WHERE id=?', sid).run()
    return reply({}, session ? 200 : 401, cookie('stillzeit', '', 0))
  }
  if (['register', 'login', 'confirm', 'registered', 'signed', 'confirmed'].includes(path)) {
    const kind =
      path === 'registered'
        ? 'register'
        : path === 'signed'
          ? 'login'
          : path === 'confirmed'
            ? 'confirm'
            : path
    if (kind === 'confirm' && !session) fail(401)
    const start = path === kind
    if (start) {
      const key = await hash((req.headers.get('CF-Connecting-IP') || 'local') + Math.floor(now / 60000))
      const out = await db.batch([
        ...['challenges', 'sessions', 'limits', 'transfers', 'stage'].map((t) =>
          sql('DELETE FROM ' + t + ' WHERE expires<=?', now),
        ),
        sql('UPDATE slots SET invite=NULL WHERE until<=?', now),
        sql(
          'INSERT INTO limits VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET n=n+1 RETURNING n',
          key,
          now + 120000,
        ),
      ])
      if (Number((out.at(-1)?.results[0] as { n: number }).n) > 24) fail(429)
      let invite = null,
        options
      if (kind === 'register') {
        invite = await hash(
          z
            .string()
            .regex(/^[A-F0-9]{32}$/)
            .parse(b.code),
        )
        const a = await sql(
          'SELECT * FROM slots WHERE invite=? AND until>? AND cred IS NULL',
          invite,
          now,
        ).first<Slot>()
        if (!a) fail(403)
        options = await generateRegistrationOptions({
          rpID,
          rpName: 'Stillzeit',
          extensions: { prf: {} } as AuthenticationExtensionsClientInputs,
          userID: bytes(a.uid),
          userName: 'Elternteil ' + a.slot,
          authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        })
      } else options = await generateAuthenticationOptions({ rpID, userVerification: 'required' })
      const flow = random()
      const made = await sql(
        'INSERT INTO challenges SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM challenges)<64',
        await hash(flow),
        options.challenge,
        kind === 'confirm' ? sid : kind,
        invite,
        now + 120000,
      ).run()
      if (!made.meta.changes) fail(429)
      return reply(options, 200, cookie('flow', flow, 120))
    }
    const c = await sql(
      'DELETE FROM challenges WHERE id=? AND kind=? AND expires>? RETURNING *',
      await hash(read('flow')),
      kind === 'confirm' ? sid : kind,
      now,
    ).first<Challenge>()
    if (!c) fail(403)
    const expected = {
      expectedChallenge: c.challenge,
      expectedOrigin: e.ORIGIN,
      expectedRPID: rpID,
      requireUserVerification: true,
    }
    const response = b.response
    if (kind === 'register') {
      const v = await verifyRegistrationResponse({ ...expected, response })
      if (!v.verified || !v.registrationInfo) fail(403)
      const k = v.registrationInfo.credential
      const updated = await sql(
        'UPDATE slots SET cred=?,pub=?,counter=?,invite=NULL,until=NULL WHERE invite=? AND until>? AND cred IS NULL',
        k.id,
        encode(k.publicKey),
        k.counter,
        c.invite,
        Date.now(),
      ).run()
      if (!updated.meta.changes) fail(403)
      return reply()
    }
    const a = await sql('SELECT * FROM slots WHERE cred=?', response.id).first<Slot>()
    if (
      !a ||
      response.response.userHandle !== encode(bytes(a.uid)) ||
      (kind === 'confirm' && session!.slot !== a.slot)
    )
      fail(403)
    const v = await verifyAuthenticationResponse({
      ...expected,
      response,
      credential: { id: a.cred, publicKey: decode(a.pub), counter: a.counter },
    })
    if (!v.verified) fail(403)
    const secret = random(),
      ttl = b.private === true ? +e.DAYS * 86400 : 3600
    const result = await db.batch([
      sql(
        'UPDATE slots SET counter=? WHERE cred=? AND counter=?',
        v.authenticationInfo.newCounter,
        a.cred,
        a.counter,
      ),
      kind === 'confirm'
        ? sql('UPDATE sessions SET fresh=? WHERE id=? AND changes()=1', now + 120000, sid)
        : sql(
            'INSERT INTO sessions(id,slot,expires) SELECT ?,?,? WHERE changes()=1',
            await hash(secret),
            a.slot,
            now + ttl * 1000,
          ),
    ])
    if (!result[1].meta.changes) fail(403)
    return kind === 'confirm' ? reply() : reply({ cred: a.cred }, 200, cookie('stillzeit', secret, ttl))
  }
  if (!session) fail(401)
  if (
    !['info', 'init', 'pull', 'push', 'stage', 'commit', 'send', 'cancel', 'status', 'take'].includes(
      path,
    )
  )
    fail(404)
  const slot = session.slot
  const vault = await sql('SELECT * FROM vault').first<{
    pid: string
    gen: number
    meta: string
    head: number
  }>()
  if (path === 'info')
    return reply({
      slot,
      cred: session.cred,
      meta: vault ? JSON.parse(vault.meta) : null,
      targets: (await sql('SELECT DISTINCT slot FROM sessions WHERE expires>?', now).all()).results.map(
        (t) => t.slot,
      ),
    })
  if (path === 'init') {
    const m = meta.parse(b.meta)
    if (slot !== 'A' || m.gen !== 1) fail(403)
    if (
      !(
        await sql('INSERT OR IGNORE INTO vault(k,pid,gen,meta) VALUES(1,?,?,?)', m.pid, 1, json(m)).run()
      ).meta.changes
    )
      fail(409)
    return reply()
  }
  if (!vault || vault.gen !== b.gen || vault.pid !== b.pid) fail(412)
  const { gen, head } = vault
  const current =
    'EXISTS(SELECT 1 FROM vault WHERE gen=? AND pid=?) AND EXISTS(SELECT 1 FROM sessions WHERE id=? AND expires>?)'
  const args = [gen, vault.pid, sid, now]
  if (path === 'pull') {
    const after = z.int().nonnegative().parse(b.after)
    if (after > head) fail(412)
    const rows = await sql(
      'SELECT packet,cursor FROM records WHERE cursor>? AND cursor<=? AND ' +
        current +
        ' ORDER BY cursor LIMIT 100',
      after,
      head,
      ...args,
    ).all<{ packet: string; cursor: number }>()
    return reply({
      head,
      items: rows.results.map((r) => ({ ...JSON.parse(r.packet), cursor: r.cursor })),
    })
  }
  if (path === 'push') {
    const op = z
      .strictObject({
        id: token,
        items: z
          .array(packet.extend({ base: token.nullable() }))
          .min(1)
          .max(3),
      })
      .parse(b.op)
    if (new Set(op.items.map((i) => i.id)).size !== op.items.length) fail()
    const digest = await hash(json(op)),
      nonce = random()
    const guard = 'EXISTS(SELECT 1 FROM receipts WHERE id=? AND nonce=?)'
    const id = [op.id, nonce]
    // Nur der Aufruf, der den Beleg mit seiner frischen Nonce anlegt, darf das Batch verändern.
    const result = await db.batch([
      sql(
        'INSERT OR IGNORE INTO receipts SELECT ?,?,?,? WHERE ' +
          current +
          op.items.map(() => ' AND (SELECT rev FROM records WHERE id=?) IS ?').join(''),
        ...id,
        digest,
        gen,
        ...args,
        ...op.items.flatMap((i) => [i.id, i.base]),
      ),
      ...op.items.flatMap(({ id: obj, rev, box }) => [
        sql('UPDATE vault SET head=head+1 WHERE ' + guard, ...id),
        sql(
          'INSERT OR REPLACE INTO records SELECT ?,?,?,head FROM vault WHERE ' + guard,
          obj,
          rev,
          json({ id: obj, rev, box }),
          ...id,
        ),
      ]),
      sql('SELECT 1 FROM receipts WHERE id=? AND digest=? AND gen=?', op.id, digest, gen),
    ])
    if (!result.at(-1)?.results.length) fail(409)
    return reply()
  }
  if (path === 'stage') {
    const items = z.array(packet).min(1).max(100).parse(b.items)
    await db.batch(
      items.map((p) =>
        sql(
          'INSERT OR IGNORE INTO stage VALUES(?,?,?,?,?,?)',
          token.parse(b.batch),
          slot,
          p.id,
          p.rev,
          json(p),
          now + 1800000,
        ),
      ),
    )
    return reply()
  }
  if (path === 'commit') {
    const m = meta.parse(b.meta),
      batch = token.parse(b.batch),
      count = z.int().nonnegative().parse(b.count)
    const rotate = m.gen === gen + 1
    if (
      m.pid !== vault.pid ||
      (!rotate && (m.gen !== gen || head !== 0 || json(m) !== vault.meta)) ||
      b.head !== head
    )
      fail(409)
    const where = 'batch=? AND owner=? AND expires>?'
    const params = [batch, slot, now]
    const result = await db.batch([
      sql(
        'INSERT OR IGNORE INTO receipts SELECT ?,?,?,? WHERE ' +
          current +
          ' AND (SELECT head FROM vault)=? AND (SELECT count(*) FROM stage WHERE ' +
          where +
          ')=? AND EXISTS(SELECT 1 FROM sessions WHERE id=? AND fresh>?)' +
          (rotate
            ? ' AND NOT EXISTS(SELECT id FROM records EXCEPT SELECT id FROM stage WHERE ' + where + ')'
            : ''),
        batch,
        batch,
        batch,
        m.gen,
        ...args,
        head,
        ...params,
        count,
        sid,
        now,
        ...(rotate ? params : []),
      ),
      sql('UPDATE sessions SET fresh=0 WHERE id=? AND changes()=1', sid),
      sql('UPDATE vault SET gen=?,meta=?,head=? WHERE changes()=1', m.gen, json(m), head + count),
      sql(
        'INSERT OR REPLACE INTO records SELECT id,rev,packet,?+row_number() OVER(ORDER BY id) FROM stage WHERE ' +
          where +
          ' AND changes()=1',
        head,
        ...params,
      ),
      sql('DELETE FROM transfers WHERE gen<>(SELECT gen FROM vault)'),
      sql('DELETE FROM stage WHERE batch=? AND owner=?', batch, slot),
    ])
    if (!result[2].meta.changes || result[3].meta.changes !== count) fail(409)
    return reply()
  }
  if (['send', 'take', 'cancel', 'status'].includes(path)) {
    const id = token.parse(b.id)
    if (path === 'send') {
      if (
        !['A', 'B'].includes(b.target) ||
        !Number.isSafeInteger(b.expires) ||
        b.expires <= now ||
        b.expires > now + 120000
      )
        fail()
      const out = await db.batch([
        sql('UPDATE sessions SET fresh=0 WHERE id=? AND fresh>?', sid, now),
        sql(
          'INSERT INTO transfers SELECT ?,?,?,?,?,? WHERE changes()=1 AND ' +
            current +
            ' AND EXISTS(SELECT 1 FROM sessions WHERE slot=? AND expires>?)',
          id,
          slot,
          b.target,
          gen,
          b.expires,
          json(box.parse(b.box)),
          ...args,
          b.target,
          now,
        ),
      ])
      if (!out[1].meta.changes) fail(403)
      return reply()
    }
    if (path === 'take') {
      const t = await sql(
        'DELETE FROM transfers WHERE id=? AND target=? AND gen=? AND expires>? RETURNING packet,expires',
        id,
        slot,
        gen,
        now,
      ).first<{ packet: string; expires: number }>()
      if (!t) fail(403)
      return reply({ box: JSON.parse(t.packet), expires: t.expires })
    }
    await sql(
      'DELETE FROM transfers WHERE expires<=? OR (id=? AND sender=? AND ?=1)',
      now,
      id,
      slot,
      Number(path === 'cancel'),
    ).run()
    return reply({
      pending: !!(await sql('SELECT id FROM transfers WHERE id=? AND sender=?', id, slot).first()),
    })
  }
  fail(404)
}
export default {
  async fetch(req: Request, e: Env) {
    try {
      return await handle(req, e)
    } catch (err) {
      return err instanceof Response ? err : reply({ error: 'Ungültige Anfrage' }, 400)
    }
  },
}
