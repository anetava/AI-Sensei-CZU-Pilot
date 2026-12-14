import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.js",
  workers: 2,
  timeout: 40000,
  reporter: "line",
  use: {
    baseURL: process.env.APP_URL || "http://127.0.0.1:3168",
    launchOptions: {
      executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    },
  },
  webServer: process.env.APP_URL
    ? undefined
    : {
        command: "node server.mjs",
        env: { PORT: "3168", DB_FILE: ":memory:" },
        port: 3168,
      },
});
