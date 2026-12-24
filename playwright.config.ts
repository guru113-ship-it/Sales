import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: process.env.APP_ORIGIN || "http://localhost:8011",
    channel: process.env.BROWSER_CHANNEL,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 920 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
