// Test dei flussi principali su un iPhone simulato (WebKit, lo stesso motore di Safari).
// Uso: npm run test:e2e
import { defineConfig, devices } from '@playwright/test';

const PORTA = 8090; // diversa da quella di `npm run serve`, così possono girare insieme

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.spec.mjs',
  fullyParallel: false,
  reporter: [['list']],
  use: {
    testIdAttribute: 'data-test',
    ...devices['iPhone 13'], // 390 × 844, touch, Safari mobile
    baseURL: `http://localhost:${PORTA}/`,
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
  },
  webServer: {
    command: 'node tools/serve.mjs',
    env: { PORT: String(PORTA) },
    url: `http://localhost:${PORTA}/`,
    reuseExistingServer: true,
  },
});
