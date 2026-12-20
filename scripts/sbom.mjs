import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
assert.equal(lock.version, pkg.version)
assert.equal(lock.packages[''].version, pkg.version)
if (process.env.GITHUB_EVENT_NAME === 'release') {
  assert.equal(process.env.GITHUB_REF_NAME, 'v' + pkg.version, 'Release-Tag und Paketversion weichen ab')
}

// npm verwendet den Ordnernamen als Projektnamen. Nur die beiden Manifeste
// in einem neutral benannten Verzeichnis auswerten, unabhängig vom Checkout.
function inventory() {
  const base = mkdtempSync(join(tmpdir(), 'sbom-'))
  const cwd = join(base, 'stillzeit')
  mkdirSync(cwd)
  const copies = []
  try {
    for (const file of ['package.json', 'package-lock.json']) {
      copyFileSync(file, join(cwd, file))
      copies.push(join(cwd, file))
    }
    return JSON.parse(
      execFileSync(
        process.execPath,
        [
          process.env.npm_execpath,
          'sbom',
          '--offline',
          '--package-lock-only',
          '--sbom-type=application',
          '--sbom-format=cyclonedx',
          '--include=dev',
          '--include=optional',
          '--include=peer',
        ],
        { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
      ),
    )
  } finally {
    for (const copy of copies) unlinkSync(copy)
    rmdirSync(cwd)
    rmdirSync(base)
  }
}

const bom = inventory()
const root = bom.metadata.component
assert.equal(bom.bomFormat, 'CycloneDX')
assert.equal(root.name, pkg.name)
assert.equal(root.version, pkg.version)
const expected = new Map()
for (const [path, entry] of Object.entries(lock.packages)) {
  if (!path) continue
  const name = entry.name ?? path.split('node_modules/').at(-1)
  const id = name + '@' + entry.version
  assert.ok(entry.license, 'Lizenz fehlt in der Lockdatei für ' + id)
  expected.set(id, entry.license)
}

const groups = new Map([
  ['App und Worker', []],
  ['Entwicklung und Tests', []],
  ['Indirekte Abhängigkeiten', []],
])
const refs = new Set([root['bom-ref']])
for (const c of bom.components) {
  const name = c.group ? c.group + '/' + c.name : c.name
  const id = name + '@' + c.version
  const license = c.licenses?.map((l) => l.expression ?? l.license?.id ?? l.license?.name).join(', ')
  assert.ok(license && expected.has(id), 'Paket oder Lizenz prüfen: ' + id)
  assert.equal(license, expected.get(id), id)
  expected.delete(id)
  refs.add(c['bom-ref'])
  const direct = lock.packages['node_modules/' + name]?.version === c.version
  const group =
    direct && Object.hasOwn(pkg.dependencies, name)
      ? 'App und Worker'
      : direct && Object.hasOwn(pkg.devDependencies, name)
        ? 'Entwicklung und Tests'
        : 'Indirekte Abhängigkeiten'
  groups.get(group).push('| `' + name + '` | ' + c.version + ' | ' + license + ' |')
}
assert.deepEqual([...expected.keys()], [], 'Unvollständige SBOM')
assert.equal(groups.get('App und Worker').length, Object.keys(pkg.dependencies).length)
assert.equal(groups.get('Entwicklung und Tests').length, Object.keys(pkg.devDependencies).length)
assert.equal(refs.size, bom.components.length + 1)
for (const dep of bom.dependencies) {
  for (const ref of [dep.ref, ...dep.dependsOn]) assert.ok(refs.has(ref), 'Unbekannte Referenz: ' + ref)
}

const lines = [
  '# Stillzeit ' + pkg.version + ' · Lizenzen',
  '',
  'Lizenzangaben aus der npm-Lockdatei einschließlich optionaler und plattformspezifischer Pakete.',
  'Die Liste umfasst auch Werkzeuge, die nicht mit der App ausgeliefert werden.',
]
for (const [title, rows] of groups) {
  lines.push(
    '',
    '## ' + title + ' (' + rows.length + ')',
    '',
    '| Paket | Version | Lizenz |',
    '| --- | --- | --- |',
    ...rows.sort(),
  )
}
mkdirSync('release', { recursive: true })
writeFileSync('release/stillzeit.cdx.json', JSON.stringify(bom, null, 2) + '\n')
writeFileSync('release/LIZENZEN.md', lines.join('\n') + '\n')
console.log('SBOM und Lizenzübersicht für ' + bom.components.length + ' Paketversionen in release/')
