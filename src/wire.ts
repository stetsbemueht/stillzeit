export function encode(a: Uint8Array) {
  let s = ''
  for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192))
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
export const decode = (s: string) =>
  Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
export const bytes = (s: string) => new TextEncoder().encode(s)
export const random = (n = 32) => encode(crypto.getRandomValues(new Uint8Array(n)))
export const hash = async (s: string) =>
  encode(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(s))))
export type Box = { salt: string; iv: string; data: string }
export type Meta = { pid: string; gen: number; wrap: Box; check: Box }
export type Packet = { id: string; rev: string; box: Box }
export type Op = { id: string; items: (Packet & { base: string | null })[] }
