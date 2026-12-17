import { expect, test, type Page } from "@playwright/test";
import { onlyReview, useModes } from "./helpers";

async function start(page: Page) {
  await page.goto("/");
  await page.getByTestId("login-bonus-receive").click({ timeout: 5000 }).catch(() => {});
  await expect(page.getByTestId("login-bonus")).toHaveCount(0);
  await page.getByTestId("play").click({ force: true });
  await expect(page.locator("[data-testid^=drop-]")).toHaveCount(4, { timeout: 10_000 });
  // 選択肢が出そろうまで待つ
  await page.waitForTimeout(500);
}

const center = async (page: Page, testId: string) => {
  const b = (await page.getByTestId(testId).first().boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, box: b };
};

test.beforeEach(async ({ page }) => {
  await useModes(page, ["wordToPicture"]);
  await onlyReview(page, "budget-1");
});

test("pressing a choice shows how to cancel, and sliding off cancels it", async ({ page }) => {
  await start(page);
  const wrong = await center(page, "drop-wrong");
  await page.mouse.move(wrong.x, wrong.y);
  await page.mouse.down();
  await expect(page.getByTestId("press-hint")).toBeVisible();
  // カードの外(画面の左端)までずらして離す
  await page.mouse.move(2, wrong.y, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId("press-hint")).toHaveCount(0);
  expect(await page.getByTestId("score").textContent()).toBe("0");
  // まだ答えられる
  await page.getByTestId("drop-correct").click();
  await expect.poll(async () => Number(await page.getByTestId("score").textContent())).toBeGreaterThan(0);
});

test("dragging shows a cancel zone, and letting go outside the cards cancels it", async ({ page }) => {
  await start(page);
  const source = await center(page, "drag-source");
  await page.mouse.move(source.x, source.y);
  await page.mouse.down();
  await page.mouse.move(source.x + 20, source.y + 40, { steps: 6 });
  await expect(page.getByTestId("drag-cancel-zone")).toBeVisible();
  await expect(page.getByTestId("drag-release-cancel")).toBeVisible();
  await page.mouse.move(source.x, source.y, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId("drag-cancel-zone")).toHaveCount(0);
  expect(await page.getByTestId("score").textContent()).toBe("0");
  await page.getByTestId("drop-correct").click();
  await expect.poll(async () => Number(await page.getByTestId("score").textContent())).toBeGreaterThan(0);
});
