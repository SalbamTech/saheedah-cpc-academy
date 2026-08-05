import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:4173/saheedah-cpc-academy/",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm run preview:github --host 127.0.0.1 --port 4173",
    url: "http://127.0.0.1:4173/saheedah-cpc-academy/",
    reuseExistingServer: true,
    timeout: 120000,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], browserName: "chromium" },
    },
  ],
});
