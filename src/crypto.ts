import { bytes, encode, decode, random, hash, type Box, type Meta } from './wire'
type Context = Pick<Meta, 'pid' | 'gen'>
type Secret = string | CryptoKey
const json = JSON.stringify
// Beide Geräte verwenden für denselben Timerstand dieselbe undurchsichtige
// Ziel-ID. Die Verschlüsselung erhält weiterhin unabhängige Zufallswerte.
export async function completionId(key: string, revision: string) {
  const raw = await crypto.subtle.importKey('raw', decode(key), 'HKDF', false, ['deriveBits'])
  const id = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: decode(revision),
      info: bytes('stillzeit/v1/automatic-completion-id'),
    },
    raw,
    256,
  )
  return encode(new Uint8Array(id))
}
async function derive(secret: Secret, purpose: string, salt: string) {
  if (typeof secret !== 'string') return secret
  const raw = await crypto.subtle.importKey('raw', decode(secret), 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: decode(salt), info: bytes('stillzeit/v1/' + purpose) },
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}
function params(m: Context, purpose: string, id: string, rev: string, iv: string, extra: unknown[]) {
  return {
    name: 'AES-GCM',
    tagLength: 128,
    iv: decode(iv),
    additionalData: bytes(json(['Stillzeit', 1, m.pid, m.gen, purpose, id, rev, ...extra])),
  }
}
export async function seal(
  secret: Secret,
  m: Context,
  purpose: string,
  id: string,
  rev: string,
  value: unknown,
  ...extra: unknown[]
): Promise<Box> {
  const salt = random(),
    iv = random(12)
  const data = await crypto.subtle.encrypt(
    params(m, purpose, id, rev, iv, extra),
    await derive(secret, purpose, salt),
    bytes(json(value)),
  )
  return { salt, iv, data: encode(new Uint8Array(data)) }
}
export async function open(
  secret: Secret,
  m: Context,
  purpose: string,
  id: string,
  rev: string,
  b: Box,
  ...extra: unknown[]
) {
  try {
    for (const v of [b.data, b.salt, b.iv]) if (encode(decode(v)) !== v) throw Error()
    const data = await crypto.subtle.decrypt(
      params(m, purpose, id, rev, b.iv, extra),
      await derive(secret, purpose, b.salt),
      decode(b.data),
    )
    return JSON.parse(new TextDecoder().decode(data))
  } catch {
    throw Error('Schlüssel oder Daten ungültig. Letzter gültiger Stand bleibt erhalten.')
  }
}
export async function recoveryCode() {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, '0'),
  )
    .join('')
    .toUpperCase()
  return (hex + (await checksum(hex))).match(/.{4}/g)!.join('-')
}
async function checksum(hex: string) {
  return [...decode(await hash(hex)).slice(0, 2)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}
async function extract(code: string) {
  const all = code.toUpperCase().replace(/[-\s]/g, ''),
    key = all.slice(0, 64)
  if (!/^[A-F0-9]{68}$/.test(all) || (await checksum(key)) !== all.slice(64))
    throw Error('Notfallschlüssel prüfen.')
  return encode(Uint8Array.from(key.match(/../g)!, (x) => parseInt(x, 16)))
}
export async function stateIDs(key: string, m: Meta): Promise<[string, string]> {
  const [name, a, b] = await open(key, m, 'verify', m.pid, '1', m.check)
  if (name !== 'Stillzeit' || a === b || ![a, b].every((v) => /^[\w-]{43}$/.test(v)))
    throw Error('Falsches Protokoll.')
  return [a, b]
}
export async function generate(code: string, prev?: Meta, ids = [random(), random()]) {
  const m = { pid: prev?.pid ?? random(), gen: (prev?.gen ?? 0) + 1 },
    key = random()
  const meta = {
    ...m,
    wrap: await seal(await extract(code), m, 'recovery', m.pid, '1', key),
    check: await seal(key, m, 'verify', m.pid, '1', ['Stillzeit', ...ids]),
  }
  if ((await recover(code, meta)) !== key) throw Error('Prüfung fehlgeschlagen.')
  return { key, meta }
}
export async function verify(key: string, m: Meta) {
  await stateIDs(key, m)
  return key
}
export async function recover(code: string, m: Meta) {
  return verify(await open(await extract(code), m, 'recovery', m.pid, '1', m.wrap), m)
}
export function transfer(code: string, m: Meta, slot: string) {
  const [prefix, pid, gen, target, id, key, rest] = code.trim().split('.')
  if (
    prefix !== 'SZ1' ||
    pid !== m.pid ||
    gen !== String(m.gen) ||
    target !== slot ||
    rest !== undefined ||
    ![id, key].every((x) => x?.match(/^[\w-]{43}$/))
  )
    throw Error('Passenden Freigabecode verwenden.')
  return { id, key }
}
export async function prf(cred: string, salt: string) {
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: decode(random()),
      rpId: location.hostname,
      userVerification: 'required',
      allowCredentials: [{ type: 'public-key', id: decode(cred) }],
      extensions: { prf: { eval: { first: decode(salt) } } } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential
  const first = (assertion?.getClientExtensionResults() as any)?.prf?.results?.first
  if (!first) throw Error('PRF auf diesem Gerät nicht verfügbar.')
  return encode(new Uint8Array(first))
}
