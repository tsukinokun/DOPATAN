import { expect, test, type Page } from "@playwright/test";
import { openHome, useModes } from "./helpers";

// 初めての人として始める(ほかのテストは練習とヒントを済ませた状態)
test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async ({ page }) => {
  await useModes(page, ["wordToPicture", "pictureToWord", "listening", "spelling"]);
});

async function dragTo(page: Page, targetTestId: string) {
  const source = (await page.getByTestId("drag-source").boundingBox())!;
  const target = (await page.getByTestId(targetTestId).first().boundingBox())!;
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 12 });
  await page.mouse.up();
}

async function stepIs(page: Page, n: number) {
  await expect(page.getByTestId("tutorial-step")).toHaveText(new RegExp(`練習 ${n} /`), { timeout: 10_000 });
  // 出題アニメーションが落ち着くのを待つ
  await page.waitForTimeout(500);
}

async function openPractice(page: Page) {
  await openHome(page);
  await page.getByTestId("play").click({ force: true });
  await expect(page).toHaveURL(/\/tutorial$/);
  await expect(page.getByTestId("tutorial")).toBeVisible();
}

const progressSize = (page: Page) =>
  page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("dopatan-progress") ?? "{}").state?.progress ?? {}).length);

test("a new player walks through the practice and then starts the real game", async ({ page }) => {
  await openPractice(page);
  await stepIs(page, 1);
  await page.getByTestId("tutorial-next").click();

  // 新しい単語:スワイプで答える
  await stepIs(page, 2);
  await expect(page.getByTestId("tutorial-text")).toContainText("NEW!");
  await dragTo(page, "drop-correct");

  // タップ:わざと間違えると、同じ問題をもう一度
  await stepIs(page, 3);
  await page.getByTestId("drop-wrong").first().click();
  await expect(page.getByTestId("tutorial-text")).toContainText("おしい");
  await expect(page.getByTestId("tutorial-text")).toContainText("もう一度", { timeout: 5000 });
  await expect(page.getByTestId("tutorial-step")).toHaveText(/練習 3 \//);
  await page.waitForTimeout(500);
  await page.getByTestId("drop-correct").click();

  // 4択・絵→英単語・リスニング
  for (const n of [4, 5, 6]) {
    await stepIs(page, n);
    await page.getByTestId("drop-correct").click();
  }
  // つづり並べ替え
  await stepIs(page, 7);
  for (const letter of "goal") await page.getByTestId(`tile-${letter}`).click();

  // コンボとフィーバー
  await stepIs(page, 8);
  await expect(page.getByTestId("hud-glow")).toBeVisible();
  await expect(page.getByTestId("score")).not.toHaveText("0");
  await page.getByTestId("tutorial-next").click();
  await expect(page.getByTestId("tutorial-text")).toContainText("これがフィーバー");
  await page.getByTestId("tutorial-next").click({ timeout: 6000 });

  await stepIs(page, 9);
  await expect(page.getByTestId("hud-glow")).toBeVisible();
  await page.getByTestId("tutorial-next").click();
  await stepIs(page, 10);
  await page.getByTestId("tutorial-next").click();
  await stepIs(page, 11);
  await page.getByTestId("tutorial-next").click();

  await expect(page).toHaveURL(/\/play$/);
  await expect(page.getByTestId("drag-source").or(page.getByTestId("spelling-board"))).toBeVisible({ timeout: 10_000 });
  // 練習の答えは学習記録に残らない
  expect(await progressSize(page)).toBe(0);
});

test("the practice can be skipped and does not come back", async ({ page }) => {
  await openPractice(page);
  await page.getByTestId("tutorial-skip").click();
  await expect(page).toHaveURL(/\/play$/);
  await openHome(page);
  await page.getByTestId("play").click({ force: true });
  await expect(page).toHaveURL(/\/play$/);
  await expect(page.getByTestId("tutorial")).toHaveCount(0);
});

test("players who already played skip the practice", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("dopatan-progress")) return;
    localStorage.setItem(
      "dopatan-progress",
      JSON.stringify({ state: { progress: {}, sessions: 3, bestScore: 0, bestCombo: 0, lastResult: null }, version: 0 }),
    );
  });
  await openHome(page);
  await page.getByTestId("play").click({ force: true });
  await expect(page).toHaveURL(/\/play$/);
  await expect(page.getByTestId("drag-source").or(page.getByTestId("spelling-board"))).toBeVisible({ timeout: 10_000 });
});

test("each screen explains itself the first time only", async ({ page }) => {
  await openHome(page);
  await page.getByTestId("open-gacha").click();
  const tip = page.locator('[data-testid="first-tip"][data-tip="gacha"]');
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("ガチャ");
  await tip.getByTestId("first-tip-ok").click();
  await expect(tip).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(1200);
  await expect(page.locator('[data-testid="first-tip"]')).toHaveCount(0);
});

test("the tutorial can be replayed from the settings", async ({ page }) => {
  await openPractice(page);
  await page.getByTestId("tutorial-skip").click();
  await expect(page).toHaveURL(/\/play$/);
  await page.goto("/settings");
  await page.getByTestId("replay-tutorial").click();
  await expect(page).toHaveURL(/\/tutorial$/);
  await expect(page.getByTestId("tutorial-step")).toHaveText(/練習 1 \//);
});
