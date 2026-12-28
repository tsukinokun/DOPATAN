import { expect, test, type Page } from "@playwright/test";
import ko from "../data/words/ko.json";
import { openHome } from "./helpers";

/** 設定を保存しておく(base を入れなければ、端末の言語から決まる) */
async function useSettings(page: Page, state: Record<string, unknown>) {
  await page.addInitScript((s) => {
    if (localStorage.getItem("dopatan-settings")) return;
    localStorage.setItem(
      "dopatan-settings",
      JSON.stringify({ state: { effectIntensity: "low", bgm: false, vibration: false, bands: [], themes: [], ...s }, version: 3 }),
    );
  }, state);
}

test.describe("on a Spanish device", () => {
  test.use({ locale: "es-ES" });

  test("the screens are in Spanish from the start", async ({ page }) => {
    await useSettings(page, { modes: ["wordToPicture"] });
    await openHome(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.getByTestId("lang-button")).toHaveText(/Aprendiendo: Inglés/);
    await expect(page.getByText("📖 Vocabulario")).toBeVisible();
    await page.goto("/settings");
    await expect(page.getByText("Mostrar significados")).toBeVisible();
  });
});

test("Korean learned in English shows English meanings", async ({ page }) => {
  await useSettings(page, { base: "en", lang: "ko", modes: ["wordToPicture"], showJapanese: true });
  await page.addInitScript((ids) => {
    if (localStorage.getItem("dopatan-progress")) return;
    const progress: Record<string, unknown> = {};
    for (const id of ids) progress[id] = { exposures: 3, box: 3, due: id === "ko-budget-1" ? 0 : 1e15, correct: 3, wrong: 0 };
    localStorage.setItem(
      "dopatan-progress",
      JSON.stringify({ state: { progress, sessions: 1, bestScore: 0, bestCombo: 0, lastResult: null }, version: 0 }),
    );
  }, ko.map((w) => w.id));
  await openHome(page);
  await expect(page.getByTestId("lang-button")).toHaveText(/Learning Korean/);
  await page.getByTestId("play").click({ force: true });
  await expect(page.getByTestId("drag-source")).toHaveText(/예산/, { timeout: 10_000 });
  await expect(page.getByTestId("drop-correct")).toContainText("budget");
});

test("your own language can be changed in the language sheet", async ({ page }) => {
  await openHome(page);
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await page.getByTestId("lang-button").click();
  // 自分の言語を英語にすると、英語は学べないのでスペイン語に移る
  await page.getByTestId("base-en").click();
  await expect(page.getByTestId("lang-button")).toHaveText(/Learning Spanish/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByTestId("lang-button").click();
  await expect(page.getByTestId("lang-en")).toHaveCount(0);
  await page.getByTestId("base-ja").click();
  await expect(page.getByTestId("lang-button")).toHaveText(/スペイン語を学習中/);
  // リロードしても選んだ言語のまま
  await page.reload();
  await expect(page.getByTestId("lang-button")).toHaveText(/スペイン語を学習中/);
});
