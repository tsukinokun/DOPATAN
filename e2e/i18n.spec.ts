import { expect, test, type Page } from "@playwright/test";
import jaWords from "../data/words/ja.json";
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

/** その言語の単語をすべて学習済みにし、1語だけ今すぐ復習にする */
async function onlyReviewIn(page: Page, ids: string[], due: string) {
  await page.addInitScript(
    ({ ids, due }) => {
      if (localStorage.getItem("dopatan-progress")) return;
      const progress: Record<string, unknown> = {};
      for (const id of ids) progress[id] = { exposures: 3, box: 3, due: id === due ? 0 : 1e15, correct: 3, wrong: 0 };
      localStorage.setItem(
        "dopatan-progress",
        JSON.stringify({ state: { progress, sessions: 1, bestScore: 0, bestCombo: 0, lastResult: null }, version: 0 }),
      );
    },
    { ids, due },
  );
}

const score = async (page: Page) => Number((await page.getByTestId("score").textContent())!.replace(/,/g, ""));

test("Korean learned in English shows English meanings", async ({ page }) => {
  await useSettings(page, { base: "en", lang: "ko", modes: ["wordToPicture"], showJapanese: true });
  await onlyReviewIn(page, ko.map((w) => w.id), "ko-budget-1");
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

test.describe("Japanese, for people whose language is not Japanese", () => {
  const ids = jaWords.map((w) => w.id);

  test("words come with furigana and English meanings", async ({ page }) => {
    await useSettings(page, { base: "en", lang: "ja", modes: ["wordToPicture"], showJapanese: true });
    await onlyReviewIn(page, ids, "ja-budget-1");
    await openHome(page);
    await expect(page.getByTestId("lang-button")).toHaveText(/Learning Japanese/);
    await page.getByTestId("play").click({ force: true });
    const word = page.getByTestId("drag-source");
    await expect(word).toContainText("予算", { timeout: 10_000 });
    // 漢字の上に読みが出る
    await expect(word.locator("ruby rt")).toHaveText("よさん");
    await expect(page.getByTestId("drop-correct")).toContainText("budget");
    await page.getByTestId("drop-correct").click();
    await expect.poll(() => score(page)).toBeGreaterThan(0);
  });

  test("spelling arranges the hiragana of the reading", async ({ page }) => {
    await useSettings(page, { base: "en", lang: "ja", modes: ["spelling"] });
    await onlyReviewIn(page, ids, "ja-budget-1");
    await openHome(page);
    await page.getByTestId("play").click({ force: true });
    await expect(page.getByTestId("spelling-board")).toBeVisible({ timeout: 10_000 });
    for (const kana of "よさん") await page.getByTestId(`tile-${kana}`).click();
    await expect.poll(() => score(page)).toBeGreaterThan(0);
  });

  test("the word book shows furigana and finds words by their reading", async ({ page }) => {
    await useSettings(page, { base: "en", lang: "ja" });
    await openHome(page);
    await page.getByTestId("open-words").click();
    await page.getByTestId("words-search").fill("よさん");
    await expect(page.getByTestId("word-row").first()).toContainText("予算");
    await expect(page.getByTestId("word-row").first().locator("ruby rt")).toHaveText("よさん");
  });

  test("is not offered when your language is Japanese", async ({ page }) => {
    await useSettings(page, { base: "en", lang: "ja" });
    await openHome(page);
    await page.getByTestId("lang-button").click();
    await expect(page.getByTestId("lang-ja")).toBeVisible();
    // 自分の言語を日本語にすると、日本語は学べないので英語に移る
    await page.getByTestId("base-ja").click();
    await expect(page.getByTestId("lang-button")).toHaveText(/英語を学習中/);
    await page.getByTestId("lang-button").click();
    await expect(page.getByTestId("lang-ja")).toHaveCount(0);
  });
});
