import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;   // not 3000, so a dev server can stay open

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: 2,          // more at once makes Chrome hang on startup now and then
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "phone", use: { ...devices["Pixel 7"], channel: "chrome" } },
  ],
  webServer: { command: `npm run build && npx next start -p ${PORT}`, port: PORT, timeout: 180_000, reuseExistingServer: false },
});
