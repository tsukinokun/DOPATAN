import { expect, test, type Page } from "@playwright/test";
import { passEventProgress, useModes } from "./helpers";

/**
 * 今日から daysAgo 日前に遊んだ台帳を先に保存しておく(今日のログインボーナスは受け取り済み)。
 * freezes を渡すと、その枚数のお休み券を持った状態にする。
 */
async function seedPlays(page: Page, daysAgo: number[], freezes = 0) {
  await page.addInitScript(
    ({ daysAgo, freezes }) => {
      if (localStorage.getItem("dopatan-wallet")) return;
      const pad = (n: number) => String(n).padStart(2, "0");
      const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const now = new Date();
      const today = keyOf(now);
      const ledger: Record<string, unknown> = {
        [`login:${today}`]: { id: `login:${today}`, at: 0, label: "", gems: 0 },
      };
      for (const n of daysAgo) {
        const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 12).getTime();
        ledger[`session:seed-${n}`] = { id: `session:seed-${n}`, at, label: "プレイ報酬", coins: 0 };
      }
      if (freezes > 0) ledger["streak:seed"] = { id: "streak:seed", at: 0, label: "", freezes };
      localStorage.setItem(
        "dopatan-wallet",
        JSON.stringify({
          state: { ledger, daily: {}, loginDates: [today], equipped: {}, lastRewards: [] },
          version: 0,
        }),
      );
    },
    { daysAgo, freezes },
  );
}

async function playOnce(page: Page) {
  await page.getByTestId("play").click({ force: true });
  await expect(page.getByTestId("drag-source")).toBeVisible({ timeout: 10_000 });
  await page.clock.fastForward("03:01");
}

test.beforeEach(async ({ page }) => {
  await useModes(page, ["wordToPicture"]);
});

test("the home chip shows the streak and opens the stamp card", async ({ page }) => {
  await seedPlays(page, [1, 2, 3, 4, 5, 6]);
  await page.goto("/");
  const chip = page.getByTestId("streak-chip");
  await expect(chip).toContainText("6日継続");
  await expect(chip).toContainText("今日まだ!");
  await chip.click();
  await expect(page.getByTestId("streak-calendar")).toBeVisible();
  await expect(page.getByTestId("streak-status")).toHaveText("今日遊ぶと7日目!");
  await expect(page.locator('[data-day="6"]')).toHaveAttribute("data-stamped", "true");
  await expect(page.locator('[data-day="7"]')).toHaveAttribute("data-stamped", "false");
  await expect(page.getByTestId("freeze-count")).toContainText("0/2");
  await page.getByTestId("streak-calendar-close").click();
  await expect(page.getByTestId("streak-calendar")).toHaveCount(0);
});

test("the 7th day stamps the card and gives a ticket and a day off, only once a day", async ({ page }) => {
  await seedPlays(page, [1, 2, 3, 4, 5, 6]);
  await page.clock.install();
  await page.goto("/");
  await playOnce(page);
  await passEventProgress(page, { keepStreak: true });

  const popup = page.getByTestId("streak-popup");
  await expect(popup).toBeVisible();
  await expect(page.getByTestId("streak-days")).toHaveText("7");
  await expect(popup.locator('[data-day="7"]')).toHaveAttribute("data-stamped", "true");
  await expect(page.getByTestId("streak-rewards")).toContainText("継続ボーナス(7日目)");
  await expect(page.getByTestId("streak-rewards")).toContainText("Rチケット×1");
  await expect(page.getByTestId("streak-rewards")).toContainText("お休み券×1");
  await expect(page.getByTestId("freeze-count")).toContainText("1/2");
  await expect(page.getByTestId("streak-next")).toContainText("次の節目 14日まで あと7日");
  await page.getByTestId("streak-receive").click();
  await expect(popup).toHaveCount(0);
  await expect(page.getByText("継続ボーナス(7日目)")).toBeVisible();

  // 同じ日の2回目は出ない
  await page.getByTestId("play-again").click();
  await expect(page.getByTestId("drag-source")).toBeVisible({ timeout: 10_000 });
  await page.clock.fastForward("03:01");
  await passEventProgress(page, { keepStreak: true });
  await page.waitForTimeout(500);
  await expect(popup).toHaveCount(0);

  await page.goto("/");
  await expect(page.getByTestId("streak-chip")).toContainText("7日継続");
  await expect(page.getByTestId("streak-chip")).not.toContainText("今日まだ!");
});

test("a day off keeps the streak after a missed day", async ({ page }) => {
  await seedPlays(page, [2, 3], 1);
  await page.clock.install();
  await page.goto("/");
  await expect(page.getByTestId("streak-chip")).toContainText("0日継続");
  await playOnce(page);
  await passEventProgress(page, { keepStreak: true });
  await expect(page.getByTestId("streak-freeze-used")).toBeVisible();
  await expect(page.getByTestId("streak-days")).toHaveText("4");
  await expect(page.getByTestId("freeze-count")).toContainText("0/2");
  await page.getByTestId("streak-receive").click();
  await expect(page.getByTestId("streak-popup")).toHaveCount(0);
});
