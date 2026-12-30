import { expect, test, type Page } from "@playwright/test";
import es from "../data/words/es.json";
import ko from "../data/words/ko.json";
import ru from "../data/words/ru.json";
import tr from "../data/words/tr.json";
import zh from "../data/words/zh.json";
import { openHome, useModes } from "./helpers";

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

const LABELS = {
  en: "🇬🇧英語を学習中",
  tr: "🇹🇷トルコ語を学習中",
  ru: "🇷🇺ロシア語を学習中",
  es: "🇪🇸スペイン語を学習中",
  ko: "🇰🇷韓国語を学習中",
  zh: "🇨🇳中国語を学習中",
};

/** ホーム上部の国のボタンを押し、下から出るシートで言語を選ぶ */
async function pickLang(page: Page, lang: keyof typeof LABELS) {
  await page.getByTestId("lang-button").click();
  await expect(page.getByTestId("lang-sheet")).toBeVisible();
  await page.getByTestId(`lang-${lang}`).click();
  await expect(page.getByTestId("lang-sheet")).toHaveCount(0);
  await expect(page.getByTestId("lang-button")).toHaveText(new RegExp(LABELS[lang]));
}

test("Turkish can be chosen on the home screen and played", async ({ page }) => {
  await useModes(page, ["wordToPicture"]);
  await onlyReviewIn(page, tr.map((w) => w.id), "tr-budget-1");
  await openHome(page);
  await expect(page.getByTestId("lang-button")).toHaveText(/英語を学習中/);
  await pickLang(page, "tr");
  // リロードしても選んだ言語のまま
  await page.reload();
  await expect(page.getByTestId("lang-button")).toHaveText(/トルコ語を学習中/);
  await page.getByTestId("play").click({ force: true });
  await expect(page.getByTestId("drag-source")).toHaveText(/bütçe/, { timeout: 10_000 });
  await page.getByTestId("drop-correct").click();
  await expect.poll(() => score(page)).toBeGreaterThan(0);
});

test("switching the language after quitting a game starts the next game in the new language", async ({ page }) => {
  await useModes(page, ["wordToPicture"]);
  await onlyReviewIn(page, tr.map((w) => w.id), "tr-budget-1");
  await openHome(page);
  // 英語で始めて、途中でやめる
  await page.getByTestId("play").click({ force: true });
  await expect(page.getByTestId("drag-source")).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("pause").click();
  await page.getByTestId("pause-quit").click();
  await expect(page).toHaveURL(/\/$/);
  // トルコ語に切り替えて、もう一度始めると、トルコ語の単語が出る
  await pickLang(page, "tr");
  await page.getByTestId("play").click({ force: true });
  await expect(page.getByTestId("drag-source")).toHaveText(/bütçe/, { timeout: 10_000 });
});

test("Russian spelling uses Cyrillic letter tiles", async ({ page }) => {
  await useModes(page, ["spelling"]);
  await onlyReviewIn(page, ru.map((w) => w.id), "ru-budget-1");
  await openHome(page);
  await pickLang(page, "ru");
  await page.getByTestId("play").click({ force: true });
  await expect(page.getByTestId("spelling-board")).toBeVisible({ timeout: 10_000 });
  for (const letter of "бюджет") await page.getByTestId(`tile-${letter}`).click();
  await expect.poll(() => score(page)).toBeGreaterThan(0);
});

test("the word book shows only the chosen language, and English progress stays", async ({ page }) => {
  await openHome(page);
  await pickLang(page, "tr");
  await page.getByTestId("open-words").click();
  await expect(page.getByTestId("words-lang")).toContainText("トルコ語");
  await expect(page.getByTestId("words-count")).toHaveText(`${tr.length.toLocaleString()}語`);
  // 英単語(budget)ではなくトルコ語で見つかる
  await page.getByTestId("words-search").fill("bütçe");
  await expect(page.getByTestId("words-count")).toHaveText(`${tr.filter((w) => w.word.includes("bütçe")).length}語`);
  await page.getByTestId("words-search").fill("budget");
  await expect(page.getByTestId("words-count")).toHaveText("0語");
  // その言語でよく使う順に分けたレベルで絞れる
  await page.getByTestId("words-search").fill("");
  await page.getByRole("button", { name: "入門", exact: true }).click();
  await expect(page.getByTestId("words-count")).toHaveText(`${tr.filter((w) => w.band === 600).length.toLocaleString()}語`);
  await page.goto("/");
  await pickLang(page, "en");
  await page.getByTestId("open-words").click();
  await expect(page.getByTestId("words-lang")).toHaveCount(0);
  await page.getByTestId("words-search").fill("budget");
  await expect(page.getByTestId("words-count")).not.toHaveText("0語");
});

test("Turkish and Russian are narrowed by their own levels, remembered per language", async ({ page }) => {
  await openHome(page);
  // 英語は TOEIC の点数帯で選ぶ
  await page.getByTestId("scope").locator("summary").click();
  await page.getByRole("button", { name: "860点" }).click();
  await expect(page.getByTestId("scope-summary")).toContainText("860点 / 全テーマ");

  // シートには、国ごとの区分の呼び方が添えてある
  await page.getByTestId("lang-button").click();
  await expect(page.getByTestId("lang-en")).toContainText("TOEIC 600〜990点");
  await expect(page.getByTestId("lang-ru")).toContainText("入門〜上級");
  await expect(page.getByTestId("lang-en")).toHaveAttribute("aria-checked", "true");
  // 背景を押すと閉じる
  await page.getByTestId("lang-sheet").click({ position: { x: 10, y: 10 } });
  await expect(page.getByTestId("lang-sheet")).toHaveCount(0);

  // ロシア語は別の範囲(はじめは全部)で、入門〜上級で選ぶ
  await pickLang(page, "ru");
  await expect(page.getByTestId("scope-summary")).toContainText("全レベル / 全テーマ");
  // 出題範囲は開いたまま
  await page.getByRole("button", { name: "初級", exact: true }).click();
  await page.getByRole("button", { name: "入門", exact: true }).click();
  await expect(page.getByTestId("scope-summary")).toContainText("入門・初級 / 全テーマ");

  // 英語に戻すと英語の範囲、ロシア語に戻すとロシア語の範囲
  await pickLang(page, "en");
  await expect(page.getByTestId("scope-summary")).toContainText("860点 / 全テーマ");
  await pickLang(page, "ru");
  await expect(page.getByTestId("scope-summary")).toContainText("入門・初級 / 全テーマ");
});

test("Spanish can be chosen and played", async ({ page }) => {
  await useModes(page, ["wordToPicture"]);
  await onlyReviewIn(page, es.map((w) => w.id), "es-meeting-1");
  await openHome(page);
  await pickLang(page, "es");
  await page.getByTestId("play").click({ force: true });
  await expect(page.getByTestId("drag-source")).toHaveText(/reunión/, { timeout: 10_000 });
  await page.getByTestId("drop-correct").click();
  await expect.poll(() => score(page)).toBeGreaterThan(0);
});

test("Korean spelling uses one tile per syllable", async ({ page }) => {
  await useModes(page, ["spelling"]);
  await onlyReviewIn(page, ko.map((w) => w.id), "ko-copier-1");
  await openHome(page);
  await pickLang(page, "ko");
  await page.getByTestId("play").click({ force: true });
  await expect(page.getByTestId("spelling-board")).toBeVisible({ timeout: 10_000 });
  for (const letter of "복사기") await page.getByTestId(`tile-${letter}`).click();
  await expect.poll(() => score(page)).toBeGreaterThan(0);
});

test("Chinese spelling uses one tile per character", async ({ page }) => {
  await useModes(page, ["spelling"]);
  await onlyReviewIn(page, zh.map((w) => w.id), "zh-copier-1");
  await openHome(page);
  await pickLang(page, "zh");
  await page.getByTestId("play").click({ force: true });
  await expect(page.getByTestId("spelling-board")).toBeVisible({ timeout: 10_000 });
  for (const letter of "复印机") await page.getByTestId(`tile-${letter}`).click();
  await expect.poll(() => score(page)).toBeGreaterThan(0);
});

test("Chinese words show pinyin in the game, and it can be turned off", async ({ page }) => {
  await useModes(page, ["wordToPicture"]);
  await onlyReviewIn(page, zh.map((w) => w.id), "zh-budget-1");
  await openHome(page);
  await pickLang(page, "zh");
  await page.getByTestId("play").click({ force: true });
  const word = page.getByTestId("drag-source");
  await expect(word).toContainText("预算", { timeout: 10_000 });
  await expect(word.locator("ruby rt")).toHaveText("yùsuàn");
  // 設定でオフにすると、ピンインは出ない
  await page.goto("/settings");
  await page.getByTestId("toggle-pinyin").click();
  await expect(page.getByTestId("toggle-pinyin")).toHaveAttribute("aria-checked", "false");
  await page.goto("/play");
  await expect(word).toContainText("预算", { timeout: 10_000 });
  await expect(word.locator("ruby")).toHaveCount(0);
});

test("the word book shows pinyin for Chinese and romanization for Korean", async ({ page }) => {
  await openHome(page);
  await pickLang(page, "zh");
  await page.getByTestId("open-words").click();
  await expect(page.getByTestId("words-count")).toHaveText(`${zh.length.toLocaleString()}語`);
  await page.getByTestId("words-search").fill("复印机");
  await page.getByTestId("word-row").first().click();
  await expect(page.getByTestId("word-sheet")).toContainText("fùyìnjī");
  await page.goto("/");
  await pickLang(page, "ko");
  await page.getByTestId("open-words").click();
  await page.getByTestId("words-search").fill("복사기");
  await page.getByTestId("word-row").first().click();
  await expect(page.getByTestId("word-sheet")).toContainText("boksagi");
});

test("other languages play their own audio files, even without a browser voice", async ({ page }) => {
  await useModes(page, ["listening"]);
  await onlyReviewIn(page, ru.map((w) => w.id), "ru-budget-1");
  await page.addInitScript(() => {
    // パソコンでよくある、ロシア語の声が無いブラウザ
    Object.defineProperty(window, "speechSynthesis", { value: undefined });
  });
  const audioRequests: string[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith("/audio/ru/")) audioRequests.push(path);
  });
  await openHome(page);
  await pickLang(page, "ru");
  await page.getByTestId("play").click({ force: true });
  await expect(page.getByTestId("speaker")).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => audioRequests.length).toBeGreaterThan(0);
});
