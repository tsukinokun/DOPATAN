import { expect, test, type Page } from "@playwright/test";

/** ウォレットを用意する。plays を渡すと、今週の調子のいいプレイをその回数だけ入れておく */
async function seed(page: Page, opts: { plays?: number; extra?: Record<string, unknown> } = {}) {
  await page.addInitScript(({ plays, extra }) => {
    if (localStorage.getItem("dopatan-wallet")) return;
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const ledger: Record<string, unknown> = { [`login:${key}`]: { id: `login:${key}`, at: 0, label: "", gems: 0 }, ...extra };
    for (let i = 0; i < plays; i++) {
      const id = `session:seed-${i}`;
      ledger[id] = {
        id,
        at: Date.now() - (plays - i) * 1000,
        label: "プレイ報酬",
        coins: 10,
        xp: 10,
        stats: { score: 16000, correct: 31, wrong: 1, maxCombo: 36, fevers: 3, newWords: 0 },
      };
    }
    localStorage.setItem(
      "dopatan-wallet",
      JSON.stringify({
        state: { ledger, daily: {}, loginDates: [key], equipped: {}, lastRewards: [] },
        version: 0,
      }),
    );
  }, { plays: opts.plays ?? 0, extra: opts.extra ?? {} });
}

test("the home banner opens this week's event", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await expect(page.getByTestId("event-banner")).toBeVisible();
  await page.getByTestId("event-banner").click();
  await expect(page).toHaveURL(/\/event$/);
  await expect(page.getByTestId("event-title")).toBeVisible();
  await expect(page.getByTestId("event-milestones").locator("li")).not.toHaveCount(0);
  await expect(page.getByTestId("event-next-goal")).toContainText("次の目標");
});

test("finishing the event sends its rewards to the present box", async ({ page }) => {
  await seed(page, { plays: 30 });
  await page.goto("/event");
  // 30回の調子のいいプレイなら、どのイベントでも完走している
  await expect(page.getByTestId("event-milestones")).not.toContainText("⬜");
  await expect(page.getByTestId("event-next-goal")).toContainText("完走おめでとう");
  // 達成済みはたたんで出す
  await expect(page.getByTestId("event-done")).toContainText("達成済み");
  await page.goto("/");
  const badge = Number(await page.getByTestId("presents-badge").textContent());
  expect(badge).toBeGreaterThan(5);

  await page.goto("/presents");
  await page.getByTestId("presents-receive-all").click();
  await expect(page.getByTestId("present-received-dialog")).toBeVisible();
  await page.getByTestId("present-received-close").click();
  await page.goto("/collection");
  await expect(page.getByTestId("tickets")).toContainText("チケット");
});

test("a skill ticket adds a copy of an owned skin", async ({ page }) => {
  await seed(page, {
    extra: {
      own: { id: "own", at: 1, label: "", skin: "bg-space" },
      tk: { id: "tk", at: 2, label: "", tickets: { SR: 1 } },
    },
  });
  await page.goto("/collection");
  await expect(page.getByTestId("ticket-SR")).toHaveText("SRチケット ×1");
  const card = page.getByTestId("skin-bg-space");
  await expect(card.getByTestId("level-badge")).toHaveText("Lv.1");
  await card.getByTestId("ticket-open-bg-space").click();
  await page.getByTestId("ticket-use-SR").click();
  await expect(card.getByTestId("level-badge")).toHaveText("Lv.2");
  await expect(page.getByTestId("ticket-SR")).toHaveCount(0);
  await expect(card.getByTestId("ticket-open-bg-space")).toHaveCount(0);
});

/** すごろくの週(2026-10-26 から4週ごと)に時計を合わせ、直前のプレイのすごろくの演出を開く */
/** plays 回のプレイを入れ、最後のプレイを「直前のプレイ」にする */
async function seedLastPlay(page: Page, plays: number) {
  await seed(page, { plays });
  await page.addInitScript((last) => {
    const raw = JSON.parse(localStorage.getItem("dopatan-wallet")!);
    if (raw.state.lastRewards.length === 0) {
      raw.state.lastRewards = [raw.state.ledger[last]];
      localStorage.setItem("dopatan-wallet", JSON.stringify(raw));
    }
  }, `session:seed-${plays - 1}`);
}

async function openSugorokuProgress(page: Page) {
  await page.clock.setSystemTime(new Date("2026-12-23T12:00:00+09:00"));
  await seed(page, { plays: 3 });
  await page.addInitScript(() => {
    const raw = JSON.parse(localStorage.getItem("dopatan-wallet")!);
    const last = raw.state.ledger["session:seed-2"];
    if (raw.state.lastRewards.length === 0) {
      raw.state.lastRewards = [last];
      localStorage.setItem("dopatan-wallet", JSON.stringify(raw));
    }
  });
  await page.goto("/event/progress");
  // クリスマスの期間中なので、先にツリーの画面が出る。「次へ」ですごろくへ
  await expect(page.getByTestId("event-progress")).toHaveAttribute("data-stage", "season");
  await page.getByTestId("event-progress").click({ position: { x: 20, y: 20 } });
  await page.getByTestId("event-next").click();
  await expect(page.getByTestId("event-progress")).toHaveAttribute("data-stage", "weekly");
  await expect(page.getByTestId("event-progress")).toContainText("すごろく");
}

test("after the week's event is finished, a play goes straight to the result", async ({ page }) => {
  // クリスマスの期間外。30回の調子のいいプレイで、どのイベントでも完走している
  await page.clock.setSystemTime(new Date("2026-12-30T12:00:00+09:00"));
  await seed(page, { plays: 31 });
  await page.addInitScript(() => {
    const raw = JSON.parse(localStorage.getItem("dopatan-wallet")!);
    if (raw.state.lastRewards.length === 0) {
      raw.state.lastRewards = [raw.state.ledger["session:seed-30"]];
      localStorage.setItem("dopatan-wallet", JSON.stringify(raw));
    }
  });
  await page.goto("/event/progress");
  await expect(page).toHaveURL(/\/result$/, { timeout: 10_000 });
});

test("the sugoroku dice stop and show their faces before the token moves", async ({ page }) => {
  await openSugorokuProgress(page);
  const dice = page.getByTestId("sugoroku-dice");
  const position = page.getByTestId("sugoroku-position");
  await expect(dice).toContainText("🎲");
  const start = await position.textContent();
  await expect(dice).toContainText("マス!");
  await expect(dice).not.toContainText("🎲");
  await expect(position).not.toHaveText(start!);
});

test("tapping while the sugoroku dice roll shows the faces instead of leaving them spinning", async ({ page }) => {
  await openSugorokuProgress(page);
  const dice = page.getByTestId("sugoroku-dice");
  await expect(dice).toContainText("🎲");
  await page.getByTestId("event-progress").click({ position: { x: 20, y: 20 } });
  await expect(dice).toContainText("マス!");
  await expect(dice).not.toContainText("🎲");
  await page.waitForTimeout(1500);
  await expect(dice).not.toContainText("🎲");
  await expect(page.getByTestId("event-next")).toHaveText("次へ ▶");
});

test("the christmas event runs next to the weekly event and its tree grows after a play", async ({ page }) => {
  await page.clock.setSystemTime(new Date("2026-12-23T12:00:00+09:00"));
  // 7回の調子のいいプレイ = 21個。20個の背景が届いている
  await seed(page, { plays: 7 });
  await page.goto("/");
  await expect(page.getByTestId("season-banner")).toContainText("ツリーを飾ろう");
  await expect(page.getByTestId("season-banner-progress")).toContainText("21 / 50 個");
  await expect(page.getByTestId("event-banner")).toContainText("すごろく");

  await page.getByTestId("season-banner").click();
  await expect(page.getByTestId("season-title")).toContainText("ツリーを飾ろう");
  await expect(page.getByTestId("tree-count")).toHaveText("21 / 50 個");
  await expect(page.getByTestId("tree-star")).toHaveAttribute("data-complete", "false");
  await expect(page.getByText("聖なる夜").first()).toBeVisible();

  await page.goto("/presents");
  await expect(page.getByText(/ツリーを飾ろう:2段目まで飾る/)).toBeVisible();
});

test("the christmas tree comes first after a play, then the weekly event, then the result", async ({ page }) => {
  await page.clock.setSystemTime(new Date("2026-12-23T12:00:00+09:00"));
  await seedLastPlay(page, 3);
  await page.goto("/event/progress");
  await expect(page.getByTestId("event-progress")).toHaveAttribute("data-stage", "season");
  await expect(page.getByTestId("season-stage-title")).toContainText("ツリーを飾ろう");
  await expect(page.getByTestId("season-gained")).toContainText("+3個(9/50)");
  await page.getByTestId("event-progress").click({ position: { x: 20, y: 20 } });
  await expect(page.getByTestId("event-next")).toHaveText("次へ ▶");
  await page.getByTestId("event-next").click();
  await expect(page.getByTestId("event-progress")).toHaveAttribute("data-stage", "weekly");
  await expect(page.getByTestId("event-progress")).toContainText("すごろく");
  await expect(page.getByTestId("season-gained")).toHaveCount(0);
  await page.getByTestId("event-next").click();
  await expect(page).toHaveURL(/\/result$/);
});

test("the christmas event is gone after 12/28", async ({ page }) => {
  await page.clock.setSystemTime(new Date("2026-12-30T12:00:00+09:00"));
  await seed(page, { plays: 1 });
  await page.goto("/");
  await expect(page.getByTestId("event-banner")).toBeVisible();
  await expect(page.getByTestId("season-banner")).toHaveCount(0);
  await page.goto("/season");
  await expect(page.getByTestId("season-closed")).toBeVisible();
});

test("the new year event opens on 1/1 with omikuji and doubled luck", async ({ page }) => {
  await page.clock.setSystemTime(new Date("2027-01-01T12:00:00+09:00"));
  await seed(page, { plays: 2 });
  await page.goto("/");
  await expect(page.getByTestId("season-banner")).toContainText("おみくじで福あつめ");
  await expect(page.getByTestId("season-banner")).toContainText("期間限定・お正月");
  await page.getByTestId("season-banner").click();
  await expect(page.getByTestId("season-title")).toContainText("おみくじで福あつめ");
  await expect(page.getByTestId("omikuji-count")).toContainText("/ 100 福");
  await expect(page.getByTestId("omikuji-last")).toContainText("さっきのおみくじ");
  await expect(page.getByText("初日の出").first()).toBeVisible();
  await expect(page.getByText("期間は1月1日〜7日")).toBeAttached();
});

test("the new year omikuji is drawn first after a play, then the weekly event", async ({ page }) => {
  await page.clock.setSystemTime(new Date("2027-01-03T12:00:00+09:00"));
  await seedLastPlay(page, 3);
  await page.goto("/event/progress");
  await expect(page.getByTestId("event-progress")).toHaveAttribute("data-stage", "season");
  await expect(page.getByTestId("season-stage-title")).toContainText("おみくじで福あつめ");
  await page.getByTestId("event-progress").click({ position: { x: 20, y: 20 } });
  await expect(page.getByTestId("season-fortune")).toContainText(/(大吉|中吉|小吉|吉)/);
  await expect(page.getByTestId("season-gained")).toContainText(/\+\d+福\(\d+\/100\)/);
  await page.getByTestId("event-next").click();
  await expect(page.getByTestId("event-progress")).toHaveAttribute("data-stage", "weekly");
  await page.getByTestId("event-next").click();
  await expect(page).toHaveURL(/\/result$/);
});

test("when the weekly event is already finished, the omikuji goes straight to the result", async ({ page }) => {
  await page.clock.setSystemTime(new Date("2027-01-03T12:00:00+09:00"));
  await seedLastPlay(page, 31);
  // 最初の30回は12/31(同じ週・お正月の前)に遊んだことにして、今週のイベントだけ完走させる
  await page.addInitScript(() => {
    const raw = JSON.parse(localStorage.getItem("dopatan-wallet")!);
    const base = Date.parse("2026-12-31T12:00:00+09:00");
    for (let i = 0; i < 30; i++) raw.state.ledger[`session:seed-${i}`].at = base + i * 1000;
    localStorage.setItem("dopatan-wallet", JSON.stringify(raw));
  });
  await page.goto("/event/progress");
  await expect(page.getByTestId("event-progress")).toHaveAttribute("data-stage", "season");
  await page.getByTestId("event-progress").click({ position: { x: 20, y: 20 } });
  await page.getByTestId("event-next").click();
  await expect(page).toHaveURL(/\/result$/);
});

test("the new year event is gone after 1/7", async ({ page }) => {
  await page.clock.setSystemTime(new Date("2027-01-08T12:00:00+09:00"));
  await seed(page, { plays: 1 });
  await page.goto("/");
  await expect(page.getByTestId("season-banner")).toHaveCount(0);
});
