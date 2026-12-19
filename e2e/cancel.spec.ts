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

/** 本物のタッチで、選択肢を押してから (dx, dy) だけ指をずらして離す */
async function touchPressAndSlide(page: Page, testId: string, dx: number, dy: number) {
  const card = await center(page, testId);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: card.x, y: card.y }] });
  await page.waitForTimeout(150);
  for (let i = 1; i <= 8; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: card.x + (dx * i) / 8, y: card.y + (dy * i) / 8 }],
    });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

const score = async (page: Page) => Number((await page.getByTestId("score").textContent())!.replace(/,/g, ""));

test("on phones, sliding a pressed choice off the card cancels it", async ({ page, isMobile }) => {
  test.skip(!isMobile, "タッチ操作はスマホの設定だけで確かめる");
  await start(page);
  const card = await center(page, "drop-wrong");
  // カードの外(画面の左端)までずらして離す
  await touchPressAndSlide(page, "drop-wrong", 4 - card.x, 0);
  await page.waitForTimeout(400);
  expect(await score(page)).toBe(0);
  // まだ答えられる
  await page.getByTestId("drop-correct").tap();
  await expect.poll(() => score(page)).toBeGreaterThan(0);
});

test("on phones, sliding a little inside the card also cancels, but a shaky tap still answers", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "タッチ操作はスマホの設定だけで確かめる");
  await start(page);
  await touchPressAndSlide(page, "drop-correct", 0, 36);
  await page.waitForTimeout(400);
  expect(await score(page)).toBe(0);
  await touchPressAndSlide(page, "drop-correct", 5, 3);
  await expect.poll(() => score(page)).toBeGreaterThan(0);
});

test("with a mouse, sliding a little inside the card cancels and says so", async ({ page }) => {
  await start(page);
  const card = await center(page, "drop-correct");
  await page.mouse.move(card.x, card.y);
  await page.mouse.down();
  await expect(page.getByTestId("press-hint")).toHaveText("はなすと決定・ずらすとキャンセル");
  await page.mouse.move(card.x + 40, card.y, { steps: 6 });
  await expect(page.getByTestId("press-hint")).toHaveText("↩ キャンセル");
  await page.mouse.up();
  await page.waitForTimeout(400);
  expect(await score(page)).toBe(0);
  await page.getByTestId("drop-correct").click();
  await expect.poll(() => score(page)).toBeGreaterThan(0);
});
