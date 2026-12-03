import { defineConfig, devices } from '@playwright/test';

const PERF_PORT = 4300;

export default defineConfig({
  testDir: './tests/performance',
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  workers: 1,
  timeout: 60_000,
  reporter: process.env['CI'] ? [['list'], ['junit', { outputFile: 'test-results-perf.xml' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PERF_PORT}`,
    trace: 'off',
    video: 'off',
    screenshot: 'off',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'node scripts/serve-dist.mjs',
    url: `http://localhost:${PERF_PORT}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 60_000,
  },
});
