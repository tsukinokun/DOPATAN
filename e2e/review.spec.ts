import { expect, test, type Page } from "@playwright/test";
import { ALL_IDS, openHome, useModes } from "./helpers";

const DAY = 86_400_000;
const WORD = "budget-1";

/** 全単語を学習済み(しばらく復習不要)にし、WORD だけを「マスター済みで予定日を過ぎた」状態にする */
async function seedForgetting(page: Page) {
  await page.addInitScript(
    ({ ids, word, day }) => {
      if (localStorage.getItem("dopatan-progress")) return;
      const progress: Record<string, unknown> = {};
      for (const id of ids) progress[id] = { exposures: 3, box: 3, due: 1e15, correct: 3, wrong: 0 };
      // 60日の間隔(箱7)で、予定日を2日過ぎている
      progress[word] = { exposures: 8, box: 7, due: Date.now() - 2 * day, correct: 8, wrong: 0 };
      localStorage.setItem(
        "dopatan-progress",
        JSON.stringify({ state: { progress, sessions: 1, bestScore: 0, bestCombo: 0, lastResult: null }, version: 0 }),
      );
    },
    { ids: ALL_IDS, word: WORD, day: DAY },
  );
}

test.beforeEach(async ({ page }) => {
  await useModes(page, ["wordToPicture"]);
  await seedForgetting(page);
});

test("a forgotten mastered word comes back with a mark, and answering it pushes the next review out", async ({
  page,
}) => {
  await openHome(page);
  await expect(page.getByTestId("home-forgetting")).toHaveText("🧠 忘れかけの単語 1語を復習しよう!");

  await page.getByTestId("play").click({ force: true });
  await expect(page.getByTestId("comeback-badge")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("comeback-badge")).toHaveText("🧠 久しぶり!");
  await page.waitForTimeout(400);
  await page.getByTestId("drop-correct").click();
  // 60日の次は120日(±10%)
  await expect(page.getByText("覚えてた!")).toBeVisible();
  await expect(page.getByText(/次の復習は1[0-3]\d日後/)).toBeVisible();
  // 次の問題には印が付かない(もう忘れかけの単語は無い)
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("comeback-badge")).toHaveCount(0);
});

test("the word book shows when a mastered word will be reviewed", async ({ page }) => {
  await openHome(page);
  await page.getByTestId("open-words").click();
  await page.getByTestId("words-search").fill("budget");
  await page.getByTestId("word-row").first().click();
  await expect(page.getByTestId("word-next-review")).toHaveText("マスター!(今が復習どき)");
});
