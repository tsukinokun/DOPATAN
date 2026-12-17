import { expect, test, type Page } from "@playwright/test";
import ru from "../data/words/ru.json";
import tr from "../data/words/tr.json";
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

async function pickLang(page: Page, lang: "en" | "tr" | "ru") {
  await page.getByTestId(`lang-${lang}`).click();
  await expect(page.getByTestId(`lang-${lang}`)).toHaveAttribute("aria-checked", "true");
}

test("Turkish can be chosen on the home screen and played", async ({ page }) => {
  await useModes(page, ["wordToPicture"]);
  await onlyReviewIn(page, tr.map((w) => w.id), "tr-budget-1");
  await openHome(page);
  await expect(page.getByTestId("lang-en")).toHaveAttribute("aria-checked", "true");
  await pickLang(page, "tr");
  // リロードしても選んだ言語のまま
  await page.reload();
  await expect(page.getByTestId("lang-tr")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("play").click({ force: true });
  await expect(page.getByTestId("drag-source")).toHaveText(/bütçe/, { timeout: 10_000 });
  await page.getByTestId("drop-correct").click();
  await expect.poll(() => score(page)).toBeGreaterThan(0);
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
  // レベルで絞れる(英語の 600点 にあたるのがレベル1)
  await page.getByTestId("words-search").fill("");
  await page.getByRole("button", { name: "レベル1" }).click();
  await expect(page.getByTestId("words-count")).toHaveText(`${tr.filter((w) => w.band === 600).length.toLocaleString()}語`);
  await page.goto("/");
  await pickLang(page, "en");
  await page.getByTestId("open-words").click();
  await expect(page.getByTestId("words-lang")).toHaveCount(0);
  await page.getByTestId("words-search").fill("budget");
  await expect(page.getByTestId("words-count")).not.toHaveText("0語");
});

test("Turkish and Russian can be narrowed by level on the home screen", async ({ page }) => {
  await openHome(page);
  await pickLang(page, "ru");
  await expect(page.getByTestId("scope-summary")).toContainText("全レベル / 全テーマ");
  await page.getByTestId("scope").locator("summary").click();
  await page.getByRole("button", { name: "レベル2" }).click();
  await page.getByRole("button", { name: "レベル1" }).click();
  await expect(page.getByTestId("scope-summary")).toContainText("レベル1・2 / 全テーマ");
  // 英語に戻すと同じ選択が点数帯で表示される
  await pickLang(page, "en");
  await expect(page.getByTestId("scope-summary")).toContainText("600・730点 / 全テーマ");
});
