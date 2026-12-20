import { defineConfig } from '@playwright/test'
export default defineConfig({
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 150000,
  expect: { timeout: 12000 },
  use: { baseURL: 'http://localhost:8788', viewport: { width: 360, height: 740 } },
  webServer: {
    command: 'node scripts/test-server.mjs',
    url: 'http://localhost:8788',
    reuseExistingServer: false,
    timeout: 90000,
  },
})
