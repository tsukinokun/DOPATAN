import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    // 練習プレイと初回ヒントは済ませた状態から始める(e2e/tutorial.spec.ts だけ空にして確かめる)
    storageState: "e2e/storage-state.json",
    // 端末の言語から自分の言語を決めるので、日本語の端末として開く(ほかの言語は e2e/i18n.spec.ts で確かめる)
    locale: "ja-JP",
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    port: PORT,
    reuseExistingServer: true,
  },
});
