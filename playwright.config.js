const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  timeout: 80000,
  retries: 0,
  testDir: './tests',
  reporter: [['html', { open: 'never', outputFolder: 'pw-report' }]],
  use: {
    headless: true,
    viewport: { width: 1280, height: 720 },
    screenshot: 'only-on-failure',
  },
});
