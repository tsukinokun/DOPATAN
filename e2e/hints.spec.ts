import { expect, test, type Page } from "@playwright/test";
import { onlyReview, passEventProgress, useModes } from "./helpers";

// 学習済みの単語を1つだけ「今すぐ復習」にして、4択の問題から始める
const WORD = "budget-1";

async function start(page: Page) {
  await page.clock.install();
  await page.goto("/");
  await page.getByTestId("login-bonus-receive").click({ timeout: 5000 }).catch(() => {});
  await expect(page.getByTestId("login-bonus")).toHaveCount(0);
  await page.getByTestId("play").click({ force: true });
}

const hiddenCards = (page: Page) => page.locator('[data-hinted="out"]');

test.describe("choices", () => {
  test.beforeEach(async ({ page }) => {
    await useModes(page, ["wordToPicture"]);
    await onlyReview(page, WORD);
  });

  test("waiting removes a wrong card every 3 seconds until only the answer is left", async ({ page }) => {
    await start(page);
    await expect(page.locator("[data-testid^=drop-]")).toHaveCount(4, { timeout: 10_000 });
    await expect(hiddenCards(page)).toHaveCount(0);
    await page.clock.fastForward(3200);
    await expect(hiddenCards(page)).toHaveCount(1);
    await expect(page.getByTestId("hint-badge")).toHaveText("💡 ヒント 1/3");
    await page.clock.fastForward(6000);
    await expect(hiddenCards(page)).toHaveCount(3);
    // 消えたカードは押しても答えにならない
    await hiddenCards(page).first().click({ force: true });
    await expect(page.getByTestId("score")).toHaveText("0");
    // 残った正解で答えると、1コンボの110点の1割
    await page.getByTestId("drop-correct").click();
    await expect(page.getByTestId("score")).toHaveText("11");
  });

  test("answering without waiting keeps the full points", async ({ page }) => {
    await start(page);
    await expect(page.locator("[data-testid^=drop-]")).toHaveCount(4, { timeout: 10_000 });
    await page.getByTestId("drop-correct").click();
    await expect(page.getByTestId("score")).toHaveText("110");
  });

  test("hints can be turned off in the settings", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.getByTestId("toggle-hints")).toHaveAttribute("aria-checked", "true");
    await page.getByTestId("toggle-hints").click();
    await expect(page.getByTestId("toggle-hints")).toHaveAttribute("aria-checked", "false");
    await page.reload();
    await expect(page.getByTestId("toggle-hints")).toHaveAttribute("aria-checked", "false");
    // 時計を早送りした直後はタップを取りこぼすことがあるので、このテストだけ本物の時間で3秒待つ
    await page.goto("/");
    await page.getByTestId("login-bonus-receive").click({ timeout: 5000 }).catch(() => {});
    await expect(page.getByTestId("login-bonus")).toHaveCount(0);
    await page.getByTestId("play").click({ force: true });
    await expect(page.locator("[data-testid^=drop-]")).toHaveCount(4, { timeout: 10_000 });
    await page.waitForTimeout(3500);
    await expect(hiddenCards(page)).toHaveCount(0);
    await expect(page.getByTestId("hint-badge")).toHaveCount(0);
    await page.getByTestId("drop-correct").click();
    await expect(page.getByTestId("score")).toHaveText("110");
  });

  test("hints do not advance while paused", async ({ page }) => {
    await start(page);
    await expect(page.locator("[data-testid^=drop-]")).toHaveCount(4, { timeout: 10_000 });
    await page.getByTestId("pause").click();
    await page.clock.fastForward(10_000);
    await page.getByTestId("pause-resume").click();
    await expect(hiddenCards(page)).toHaveCount(0);
  });

  test("a hinted word shows 💡 on the result and becomes a weak word", async ({ page }) => {
    await start(page);
    await expect(page.locator("[data-testid^=drop-]")).toHaveCount(4, { timeout: 10_000 });
    await page.clock.fastForward(3200);
    await expect(hiddenCards(page)).toHaveCount(1);
    await page.getByTestId("drop-correct").click();
    await expect(page.getByTestId("score")).toHaveText("55");
    await page.clock.fastForward("01:31");
    await passEventProgress(page);
    await expect(page.getByTestId("result-words")).toContainText("💡 budget");
    await page.goto("/words");
    await page.getByTestId("words-tab-weak").click();
    await expect(page.getByTestId("words-list")).toContainText("budget");
  });
});

test("listening shows the Japanese first", async ({ page }) => {
  await useModes(page, ["listening"]);
  await onlyReview(page, WORD);
  await start(page);
  await expect(page.getByTestId("speaker")).toBeVisible({ timeout: 10_000 });
  await page.clock.fastForward(3200);
  await expect(page.getByTestId("hint-ja")).toContainText("予算");
  await expect(hiddenCards(page)).toHaveCount(0);
  await page.clock.fastForward(3000);
  await expect(hiddenCards(page)).toHaveCount(1);
});

test("spelling lights up the next letter", async ({ page }) => {
  await useModes(page, ["spelling"]);
  await onlyReview(page, WORD);
  await start(page);
  await expect(page.getByTestId("spelling-board")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('[data-hint="next"]')).toHaveCount(0);
  await page.clock.fastForward(3200);
  await expect(page.locator('[data-hint="next"]')).toHaveText("b");
  await page.locator('[data-hint="next"]').click();
  // 押したら次の文字までまた3秒待つ
  await expect(page.locator('[data-hint="next"]')).toHaveCount(0);
  await page.clock.fastForward(3200);
  await expect(page.locator('[data-hint="next"]')).toHaveText("u");
});

test("spelling lights up the undo button after a wrong letter", async ({ page }) => {
  await useModes(page, ["spelling"]);
  await onlyReview(page, WORD);
  await start(page);
  await expect(page.getByTestId("spelling-board")).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("tile-u").click();
  await page.clock.fastForward(3200);
  await expect(page.getByTestId("spelling-undo")).toHaveAttribute("data-hint", "undo");
  await expect(page.locator('[data-hint="next"]')).toHaveCount(0);
  await page.getByTestId("spelling-undo").click();
  await page.clock.fastForward(3200);
  await expect(page.locator('[data-hint="next"]')).toHaveText("b");
});
