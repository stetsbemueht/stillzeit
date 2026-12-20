import { execFileSync } from 'node:child_process'
function wrangler(...args) {
  execFileSync(
    process.execPath,
    [
      'node_modules/wrangler/bin/wrangler.js',
      ...args,
      '--local',
      '-c',
      'local.jsonc',
      '--persist-to',
      '.wrangler/e2e',
    ],
    { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } },
  )
}
wrangler('d1', 'migrations', 'apply', 'stillzeit')
wrangler(
  'dev',
  '--port',
  '8788',
  '--var',
  'ORIGIN:http://localhost:8788',
  '--show-interactive-dev-session=false',
)
