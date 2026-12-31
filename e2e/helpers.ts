import { expect, type Page } from "@playwright/test";
import w600 from "../data/words/600.json";
import w730 from "../data/words/730.json";
import w860 from "../data/words/860.json";
import w990 from "../data/words/990.json";

export const ALL_IDS: string[] = [w600, w730, w860, w990].flat().map((w) => w.id);

/** 出題形式を絞った設定を、ページを開く前に保存しておく */
export async function useModes(page: Page, modes: string[]) {
  await page.addInitScript((m) => {
    if (localStorage.getItem("dopatan-settings")) return;
    localStorage.setItem(
      "dopatan-settings",
      JSON.stringify({
        state: {
          showJapanese: true,
          effectIntensity: "low",
          sound: true,
          bgm: false,
          vibration: false,
          modes: m,
          bands: [],
          themes: [],
        },
        version: 1,
      }),
    );
  }, modes);
}

/** 全単語を学習済み(しばらく復習不要)にし、指定した1語だけを今すぐ復習する状態にする */
export async function onlyReview(page: Page, dueId: string) {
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
    { ids: ALL_IDS, due: dueId },
  );
}

/** ホームを開き、その日最初に出るログインボーナスを閉じる */
export async function openHome(page: Page) {
  await page.goto("/");
  const receive = page.getByTestId("login-bonus-receive");
  await receive.click({ timeout: 5000 }).catch(() => {});
  await expect(page.getByTestId("login-bonus")).toHaveCount(0);
}

/**
 * プレイが終わるとイベントの画面が出るので、進む演出を確かめてから結果画面へ進む。
 * その日最初のプレイなら結果画面に継続ボーナスが出るので、受け取って閉じる。
 */
export async function passEventProgress(page: Page, { keepStreak = false } = {}) {
  await expect(page).toHaveURL(/\/event\/progress$/, { timeout: 10_000 });
  await expect(page.getByTestId("event-progress")).toBeVisible();
  // 季節イベントの期間中は、季節イベント → 今週のイベントの順に出るので、結果画面まで「次へ」を押す
  for (let i = 0; i < 3 && !/\/result$/.test(page.url()); i++) {
    const stage = await page.getByTestId("event-progress").getAttribute("data-stage").catch(() => null);
    await page.getByTestId("event-next").click().catch(() => {});
    if (stage) await expect(page.getByTestId("event-progress")).not.toHaveAttribute("data-stage", stage).catch(() => {});
  }
  await expect(page).toHaveURL(/\/result$/, { timeout: 10_000 });
  if (keepStreak) return;
  await dismissStreak(page);
}

/** 継続ボーナスのポップアップが出ていれば受け取って閉じる */
export async function dismissStreak(page: Page) {
  await page
    .getByTestId("streak-receive")
    .click({ timeout: 2000 })
    .catch(() => {});
  await expect(page.getByTestId("streak-popup")).toHaveCount(0);
}
