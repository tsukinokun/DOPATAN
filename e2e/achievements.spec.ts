import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("dopatan-wallet")) return;
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    localStorage.setItem(
      "dopatan-wallet",
      JSON.stringify({
        state: {
          ledger: {
            [`login:${key}`]: { id: `login:${key}`, at: 0, label: "", gems: 0 },
            "ach:first": { id: "ach:first", at: 0, label: "実績解除:はじめの一歩", gems: 20 },
            "session:a": {
              id: "session:a",
              at: 0,
              label: "プレイ報酬",
              coins: 10,
              stats: { score: 1200, correct: 12, wrong: 0, maxCombo: 12, fevers: 0, newWords: 0 },
            },
          },
          daily: {},
          loginDates: [key],
          equipped: {},
          lastRewards: [],
        },
        version: 0,
      }),
    );
  });
});

test("achievements split into not-yet-earned and all", async ({ page }) => {
  await page.goto("/collection");
  await page.getByTestId("collection-tab-achievements").click();
  const list = page.getByTestId("achievements");

  // 未取得:達成済みは出さず、あと少しのものから並ぶ
  await expect(page.getByTestId("achievements-mode-locked")).toHaveAttribute("aria-selected", "true");
  await expect(list.locator('[data-done="true"]')).toHaveCount(0);
  await expect(list.locator('[data-done="false"]').first()).toBeVisible();
  await expect(list).not.toContainText("はじめの一歩");
  // ノーミス12問 → 「ノーミス!」(20問)は 12 / 20 と出る
  await expect(list.locator('[data-testid="achievement"]', { hasText: "ノーミス!" })).toContainText("12 / 20");

  // すべて:種類ごとに分かれ、達成済みも出る
  await page.getByTestId("achievements-mode-all").click();
  await expect(page.getByTestId("achievements-group-play")).toContainText("はじめの一歩");
  await expect(page.getByTestId("achievements-group-play").locator('[data-done="true"]')).toHaveCount(1);
  await expect(page.getByTestId("achievements-group-event")).toBeVisible();
  const total = await list.locator('[data-testid="achievement"]').count();
  expect(total).toBeGreaterThanOrEqual(50);
});
