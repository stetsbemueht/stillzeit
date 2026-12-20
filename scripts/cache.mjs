import { readFileSync as read, writeFileSync as write, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Resvg } from '@resvg/resvg-js'
for (const [file, size] of Object.entries({ icon192: 192, icon512: 512, apple: 180, mask: 512 })) {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 72 72"><rect width="72" height="72" fill="#e2f4ec"/><g transform="translate(16 12)">' +
    read('public/drop.svg', 'utf8')
      .replace(/<svg[^>]*>/, '')
      .replace('</svg>', '') +
    '</g></svg>'
  write('dist/' + file + '.png', new Resvg(svg).render().asPng())
}
const files = readdirSync('dist', { recursive: true })
  .map((s) => '/' + s.replaceAll('\\', '/'))
  .filter((s) =>
    /^\/(assets\/[\w.-]+\.(js|css)|index\.html|theme\.js|manifest\.webmanifest|(apple|mask|icon192|icon512)\.png|(drop|moon)\.svg)$/.test(
      s,
    ),
  )
const hashes = Object.fromEntries(
  files.map((s) => [
    s,
    createHash('sha256')
      .update(read('dist' + s))
      .digest('base64'),
  ]),
)
const version = createHash('sha256').update(JSON.stringify(hashes)).digest('hex')
write(
  'dist/sw.js',
  `
const assets=${JSON.stringify(hashes)}, version='stillzeit-${version}'
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(version)
 for(const path in assets){
 const url=path==='/index.html'?'/':path
 const r=await fetch(url,{cache:'no-store',credentials:'omit'})
 if(!r.ok||btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',await r.clone().arrayBuffer()))))!==assets[path])throw Error('Dateiprüfung')
 await cache.put(url,r)
 }
 // Erst die vollständige Offline-Version übernehmen. Offene Seiten laden selbst neu.
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 // Offene Seiten können noch das QR-Modul der Vorversion nachladen.
 const older=(await caches.keys()).filter(key=>key.startsWith('stillzeit-')&&key!==version)
 for(const key of older.slice(0,-1))await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method!=='GET'||u.origin!==location.origin||u.search||u.pathname.startsWith('/api'))return
 if(u.pathname==='/'||Object.hasOwn(assets,u.pathname))e.respondWith(caches.open(version).then(c=>c.match(u.pathname)).then(r=>r||fetch(e.request)))
 else if(/^\\/assets\\/[\\w-]+\\.js$/.test(u.pathname))e.respondWith(caches.match(u.pathname).then(r=>r||fetch(e.request)))
})
`,
)
