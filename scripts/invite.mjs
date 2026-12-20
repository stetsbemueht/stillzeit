import { randomBytes, createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import qr from 'qrcode'
const args = process.argv.slice(2)
const slot = args[args.indexOf('--slot') + 1],
  reset = args.includes('--reset')
if (
  !args.includes('--slot') ||
  !['A', 'B'].includes(slot) ||
  Number(args.includes('--local')) + Number(args.includes('--remote')) !== 1 ||
  !process.stdout.isTTY ||
  !process.stdin.isTTY ||
  process.env.CI
)
  throw Error(
    'Interaktives Terminal, --slot A oder B und genau ein Ziel --local oder --remote erforderlich.',
  )
const remote = args.includes('--remote')
if (reset) {
  const io = createInterface({ input: process.stdin, output: process.stdout })
  const check = await io.question(
    'Zugang ' +
      slot +
      ' ' +
      (remote ? 'PRODUKTIV' : 'lokal') +
      ' widerrufen? RESET ' +
      slot +
      ' eingeben > ',
  )
  io.close()
  if (check !== 'RESET ' + slot) process.exit(1)
}
const code = randomBytes(16).toString('hex').toUpperCase()
const hash = createHash('sha256').update(code).digest('base64url')
const sql =
  'UPDATE slots SET ' +
  (reset ? 'cred=NULL,pub=NULL,counter=0,' : '') +
  "invite='" +
  hash +
  "',until=1000*(unixepoch()+900) WHERE slot='" +
  slot +
  "'" +
  (reset ? '' : ' AND cred IS NULL') +
  ' RETURNING slot'
const result = execFileSync(
  process.execPath,
  [
    'node_modules/wrangler/bin/wrangler.js',
    'd1',
    'execute',
    'stillzeit',
    '-c',
    remote ? 'wrangler.production.jsonc' : 'local.jsonc',
    remote ? '--remote' : '--local',
    '--json',
    '--command',
    sql,
  ],
  { encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } },
)
if (!JSON.parse(result)[0]?.results?.length) throw Error('Zugang bereits besetzt.')
process.stdout.write(
  'Elternteil ' +
    slot +
    ' · 15 Minuten\n' +
    (await qr.toString(code, { type: 'terminal', small: true })) +
    '\n' +
    code.match(/.{4}/g).join('-') +
    '\n',
)
