import { expect, test, type Page } from "@playwright/test";
import w600 from "../data/words/600.json";
import { openHome, useModes } from "./helpers";

const WEAK = ["meeting-1", "agenda-1", "delay-1", "cancel-1", "order-1"];
const MASTERED = "refund-1";

/** 苦手な単語を5つ、マスターした単語を1つ仕込む */
async function seedProgress(page: Page, weakIds: string[]) {
  await page.addInitScript(
    ({ weak, mastered }) => {
      if (localStorage.getItem("dopatan-progress")) return;
      const progress: Record<string, unknown> = {};
      for (const id of weak) progress[id] = { exposures: 4, box: 1, due: 1e15, correct: 1, wrong: 3 };
      progress[mastered] = { exposures: 8, box: 5, due: 1e15, correct: 8, wrong: 0 };
      localStorage.setItem(
        "dopatan-progress",
        JSON.stringify({ state: { progress, sessions: 2, bestScore: 0, bestCombo: 0, lastResult: null }, version: 0 }),
      );
    },
    { weak: weakIds, mastered: MASTERED },
  );
}

test.beforeEach(async ({ page }) => {
  await useModes(page, ["wordToPicture"]);
});

test("the word book lists, searches and shows details", async ({ page }) => {
  await seedProgress(page, WEAK);
  await openHome(page);
  await page.getByTestId("open-words").click();
  await expect(page).toHaveURL(/\/words$/);
  await expect(page.getByTestId("word-row")).toHaveCount(50);
  await page.getByTestId("words-more").click();
  await expect(page.getByTestId("word-row")).toHaveCount(100);

  await page.getByTestId("words-search").fill("会議");
  await expect(page.getByTestId("words-list")).toContainText("meeting");

  await page.getByTestId("words-search").fill("");
  await page.getByTestId("words-tab-mastered").click();
  await expect(page.getByTestId("word-row")).toHaveCount(1);
  await expect(page.getByTestId("words-list")).toContainText("refund");

  await page.getByTestId("words-tab-weak").click();
  await expect(page.getByTestId("word-row")).toHaveCount(WEAK.length);
  await page.getByTestId("word-row").first().click();
  const sheet = page.getByTestId("word-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("word-record")).toHaveText("1 / 3");
  await sheet.getByTestId("word-speak").click();
  await page.getByTestId("word-sheet-close").click();
  await expect(sheet).toHaveCount(0);
});

test("weak practice asks only the weak words, then play goes back to normal", async ({ page }) => {
  await seedProgress(page, WEAK);
  await openHome(page);
  await expect(page.getByTestId("home-weak")).toContainText(`${WEAK.length}語`);
  await page.getByTestId("open-words").click();
  await page.getByTestId("weak-practice").click();
  await expect(page).toHaveURL(/\/play$/);
  await expect(page.getByTestId("weak-mode")).toBeVisible();
  const words = new Set(w600.filter((w) => WEAK.includes(w.id)).map((w) => w.word));
  for (let i = 0; i < 4; i++) {
    await expect(page.getByTestId("drag-source")).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(450);
    expect(words).toContain((await page.getByTestId("drag-source").textContent())!.trim());
    await page.getByTestId("drop-correct").first().click();
    await page.waitForTimeout(900);
  }
  await page.getByTestId("pause").click();
  await page.getByTestId("pause-quit").click();
  await expect(page).toHaveURL(/\/$/);
  // 離れたページは隠して残されるので、見えている PLAY を押す(ずっと弾んでいるので force)
  await page.locator('[data-testid="play"]:visible').click({ force: true });
  await expect(page.getByTestId("drag-source")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("weak-mode")).toHaveCount(0);
});

test("weak practice waits until enough words are missed", async ({ page }) => {
  await seedProgress(page, WEAK.slice(0, 2));
  await openHome(page);
  await expect(page.getByTestId("home-weak")).toHaveCount(0);
  await page.getByTestId("open-words").click();
  await expect(page.getByTestId("weak-practice")).toContainText("2語");
  await expect(page.getByText("4語たまると練習できます")).toBeVisible();
});

test("the home screen folds the question range and still changes it", async ({ page }) => {
  await openHome(page);
  await expect(page.getByTestId("scope-summary")).toContainText("全スコア / 全テーマ");
  await page.getByTestId("scope").locator("summary").click();
  await page.getByRole("button", { name: "600点" }).click();
  await expect(page.getByTestId("scope-summary")).toContainText("600点 / 全テーマ");
});
