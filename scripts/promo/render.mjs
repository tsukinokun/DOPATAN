// X(旧Twitter)用の告知画像と、SNS で共有したときのカード画像(OGP)を作る: node scripts/promo/render.mjs
//
// スキンの色・模様・絵文字は lib/skins.ts から読むので、アプリの見た目とそろう。
// 1200×675(X のタイムラインで切れない 16:9)の PNG を promo/ に書き出す。
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LEVEL_COPIES, MAX_SKIN_LEVEL, PERK_LABEL, perkPercent, SKINS } from "../../lib/skins.ts";

const INVITE_GEMS = Number(/INVITE_GEMS = (\d+)/.exec(readFileSync(new URL("../../lib/social/rewards.ts", import.meta.url), "utf8"))[1]);
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = new URL("../..", import.meta.url).pathname;
const logo = `data:image/svg+xml;base64,${readFileSync(join(ROOT, "public", "logo.svg")).toString("base64")}`;

const NEW_SKINS = ["bg-pancake", "bg-strawberry", "bg-jungle", "bg-sweets", "fx-ramen", "fx-cats", "fx-penguin", "fx-panda", "snd-chick"];
const RARITY_COLOR = { N: "#e2e8f0", R: "#7dd3fc", SR: "#c4b5fd", SSR: "linear-gradient(90deg,#ff3d7f,#ffd23f,#3ee6c1,#2ec5ff)" };
const SOUND_EMOJI = { "snd-chick": "🐤🔊", "ev-xmas-snd": "🔔🎶", "ev-ny-snd": "🎍🎶" };
const CATEGORY = { background: "背景", effect: "エフェクト", sound: "効果音" };

const page = (body, bg = "linear-gradient(135deg, #7b2ff7, #f107a3 55%, #ff9a3c)", height = 675) => `<!doctype html><html lang="ja"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@800;900&display=block" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: ${height}px; overflow: hidden; font-family: "M PLUS Rounded 1c", "Noto Color Emoji", sans-serif; font-weight: 900; color: #1a1033;
    background: ${bg}; position: relative; }
  body::before { content: ""; position: absolute; inset: 0; background: radial-gradient(#ffffff33 2px, transparent 2px) 0 0 / 28px 28px; }
  .wrap { position: relative; height: 100%; padding: 28px 48px; display: flex; flex-direction: column; }
  .logo { width: 230px; }
  .title { color: #fff; font-size: 64px; line-height: 1.1; -webkit-text-stroke: 4px #1a1033; paint-order: stroke fill; text-shadow: 6px 6px 0 #1a1033; }
  .sub { color: #fff; font-size: 26px; -webkit-text-stroke: 2px #1a1033; paint-order: stroke fill; text-shadow: 3px 3px 0 #1a1033; }
  .pop { border: 5px solid #1a1033; box-shadow: 6px 6px 0 #1a1033; border-radius: 22px; background: #fff; }
  .emoji { font-family: "Noto Color Emoji"; }
</style></head><body><div class="wrap">${body}</div></body></html>`;

function swatch(skin) {
  if (skin.category === "background") {
    const { from, via, to, pattern } = skin.look;
    return `<div style="height:100%;background:${pattern ? `${pattern},` : ""}linear-gradient(135deg,${from},${via},${to})"></div>`;
  }
  if (skin.category === "effect") {
    const { colors, emojis } = skin.look;
    return `<div style="height:100%;display:grid;place-items:center;background:linear-gradient(135deg,${colors[0]}55,${colors[colors.length - 1]}55)">
      <span class="emoji" style="font-size:46px;letter-spacing:2px">${emojis.join("")}</span></div>`;
  }
  return `<div style="height:100%;display:grid;place-items:center;background:#e0e7ff"><span class="emoji" style="font-size:46px">${SOUND_EMOJI[skin.id] ?? "🔊"}</span></div>`;
}

function card(skin) {
  const ssr = skin.rarity === "SSR";
  return `<div class="pop" style="overflow:hidden;display:flex;flex-direction:column">
    <div style="height:92px;border-bottom:4px solid #1a1033">${swatch(skin)}</div>
    <div style="padding:6px 10px 8px;display:flex;flex-direction:column;gap:2px">
      <div style="display:flex;align-items:center;gap:6px">
        <span style="background:${RARITY_COLOR[skin.rarity]};border:3px solid #1a1033;border-radius:8px;padding:0 7px;font-size:15px;${ssr ? "color:#fff;-webkit-text-stroke:1px #1a1033;paint-order:stroke fill" : ""}">${skin.rarity}</span>
        <span style="font-size:13px;color:#64748b">${CATEGORY[skin.category]}</span>
      </div>
      <span style="font-size:22px;white-space:nowrap">${skin.name}</span>
      <span style="font-size:14px;color:#047857">${PERK_LABEL[skin.perk]} +${perkPercent(skin, 1)}%〜</span>
    </div>
  </div>`;
}

const fresh = NEW_SKINS.map((id) => SKINS.find((s) => s.id === id));
const skinsHtml = page(`
  <div style="display:flex;align-items:center;justify-content:space-between">
    <img class="logo" src="${logo}">
    <span class="pop" style="padding:6px 18px;font-size:24px;background:#ffd23f">ガチャに追加!</span>
  </div>
  <div style="display:flex;align-items:baseline;gap:18px;margin-top:4px">
    <span class="title"><span class="emoji">🍜🐼</span> 新スキン 9種 登場!</span>
    <span class="sub">テーマは「食べ物と動物」</span>
  </div>
  <div style="flex:1;display:grid;grid-template-columns:repeat(5,1fr);grid-template-rows:repeat(2,1fr);gap:16px;margin-top:18px">
    ${fresh.map(card).join("")}
    <div class="pop" style="display:grid;place-items:center;text-align:center;background:#ffd23f;font-size:24px;line-height:1.35"><span class="emoji" style="font-size:44px">🎰</span>いますぐ<br>ガチャを回そう</div>
  </div>`);

const gold = SKINS.find((s) => s.id === "bg-gold");
const steps = LEVEL_COPIES.slice(5).map((n, i) => ({ level: 6 + i, copies: n, perk: perkPercent(gold, 6 + i) }));
const levelHtml = page(`
  <div style="display:flex;align-items:center;justify-content:space-between">
    <img class="logo" src="${logo}">
    <span class="pop" style="padding:6px 18px;font-size:24px;background:#3ee6c1">アップデート</span>
  </div>
  <span class="title" style="margin-top:8px">スキンのレベル上限アップ!</span>
  <div style="display:flex;align-items:center;justify-content:center;gap:28px;margin-top:22px">
    <div class="pop" style="padding:12px 28px;text-align:center">
      <div style="font-size:22px;color:#64748b">いままで</div>
      <div style="font-size:72px;line-height:1">Lv.5</div>
    </div>
    <span class="title" style="font-size:90px">➜</span>
    <div class="pop" style="padding:12px 34px;text-align:center;background:linear-gradient(90deg,#ff3d7f,#ffd23f,#3ee6c1,#2ec5ff)">
      <div style="font-size:22px;color:#fff;-webkit-text-stroke:1.5px #1a1033;paint-order:stroke fill">これから</div>
      <div style="font-size:96px;line-height:1;color:#fff;-webkit-text-stroke:4px #1a1033;paint-order:stroke fill;text-shadow:5px 5px 0 #1a1033">Lv.${MAX_SKIN_LEVEL}</div>
    </div>
  </div>
  <div class="pop" style="margin-top:26px;padding:14px 20px;display:flex;flex-direction:column;gap:10px">
    <div style="display:grid;grid-template-columns:160px repeat(5,1fr);gap:8px;text-align:center;font-size:24px">
      <span style="text-align:left;color:#64748b;font-size:20px;align-self:center">レベル</span>
      ${steps.map((s) => `<span style="background:#fef3c7;border:3px solid #1a1033;border-radius:12px">Lv.${s.level}</span>`).join("")}
      <span style="text-align:left;color:#64748b;font-size:20px;align-self:center">合計枚数</span>
      ${steps.map((s) => `<span>${s.copies}枚</span>`).join("")}
      <span style="text-align:left;color:#64748b;font-size:20px;align-self:center">SSR の効果</span>
      ${steps.map((s) => `<span style="color:#047857">+${s.perk}%</span>`).join("")}
    </div>
  </div>
  <div class="sub" style="margin-top:16px;text-align:center">Lv.5 のあとにかぶった分も数えるので、たくさん持っている人はもうレベルアップ!</div>`);

// クリスマスイベント
const XMAS_BG = "linear-gradient(160deg, #0b1d51, #14532d 60%, #7f1d1d)";
const XMAS_SKINS = [
  ["ev-xmas-bg", "20個"],
  ["ev-xmas-fx", "40個"],
  ["ev-xmas-snd", "50個"],
].map(([id, at]) => ({ skin: SKINS.find((s) => s.id === id), at }));
const ROWS = [1, 2, 3, 4, 5, 5, 6, 7, 8, 9];
const BALLS = ["🔴", "🟡", "🔵", "🎁", "🔔", "🟣", "🍬", "🧦"];
let ball = 0;
const treeHtml = `<div style="display:flex;flex-direction:column;align-items:center">
  <span class="emoji" style="font-size:64px;line-height:1">⭐</span>
  <div style="position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;margin-top:-8px">
    <div style="position:absolute;inset:-4px 0 0 0;background:linear-gradient(#22c55e,#166534);clip-path:polygon(50% 0,100% 100%,0 100%)"></div>
    ${ROWS.map((n) => `<div style="position:relative;display:flex;gap:3px">${Array.from({ length: n }, () => `<span class="emoji" style="width:38px;text-align:center;font-size:28px">${BALLS[ball++ % BALLS.length]}</span>`).join("")}</div>`).join("")}
  </div>
  <div style="width:56px;height:26px;background:#92400e;border:4px solid #1a1033;border-top:0;border-radius:0 0 8px 8px"></div>
</div>`;
const step = (emoji, text) => `<div class="pop" style="padding:12px 18px;display:flex;align-items:center;gap:14px;font-size:27px;line-height:1.3"><span class="emoji" style="font-size:40px">${emoji}</span><span>${text}</span></div>`;
const xmasEventHtml = page(`
  <div style="display:flex;align-items:center;justify-content:space-between">
    <img class="logo" src="${logo}">
    <span class="pop" style="padding:6px 18px;font-size:24px;background:#ef4444;color:#fff">12/22(火)〜12/28(月)</span>
  </div>
  <span class="title" style="margin-top:6px"><span class="emoji">🎄</span> クリスマスイベント開催!</span>
  <div style="flex:1;display:flex;gap:40px;align-items:center;margin-top:8px">
    ${treeHtml}
    <div style="flex:1;display:flex;flex-direction:column;gap:14px">
      <span class="sub" style="font-size:34px">「ツリーを飾ろう」</span>
      ${step("🎮", "遊ぶたびにオーナメントをゲット")}
      ${step("🎅", "12/25 はもらえる数が <span style='color:#dc2626'>2倍!</span>")}
      ${step("🎁", "限定スキン <span style='color:#dc2626'>3種</span> がもらえる!")}
    </div>
  </div>`, XMAS_BG);
const xmasSkinsHtml = page(`
  <div style="display:flex;align-items:center;justify-content:space-between">
    <img class="logo" src="${logo}">
    <span class="pop" style="padding:6px 18px;font-size:24px;background:#22c55e;color:#fff">期間限定・ガチャには出ません</span>
  </div>
  <span class="title" style="margin-top:6px"><span class="emoji">🎁</span> クリスマス限定スキン 3種!</span>
  <div style="flex:1;display:grid;grid-template-columns:repeat(3,1fr);gap:28px;margin-top:22px">
    ${XMAS_SKINS.map(({ skin, at }) => `<div style="display:flex;flex-direction:column;gap:12px">
      <span class="pop" style="align-self:center;padding:4px 18px;font-size:24px;background:#fde047">🎄 オーナメント${at}</span>
      <div class="pop" style="flex:1;overflow:hidden;display:flex;flex-direction:column">
        <div style="flex:1;border-bottom:4px solid #1a1033">${swatch(skin).replace("font-size:46px", "font-size:72px")}</div>
        <div style="padding:10px 14px;display:flex;flex-direction:column;gap:4px">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="background:${RARITY_COLOR.SSR};border:3px solid #1a1033;border-radius:8px;padding:0 8px;font-size:18px;color:#fff;-webkit-text-stroke:1px #1a1033;paint-order:stroke fill">SSR</span>
            <span style="font-size:17px;color:#64748b">${CATEGORY[skin.category]}</span>
          </div>
          <span style="font-size:32px;white-space:nowrap">${skin.name}</span>
          <span style="font-size:18px;color:#047857">${PERK_LABEL[skin.perk]} +${perkPercent(skin, 1)}%〜</span>
        </div>
      </div>
    </div>`).join("")}
  </div>
  <div class="sub" style="margin-top:16px;text-align:center">50個飾ってツリーを完成させよう!12/28(月)まで</div>`, XMAS_BG);

// お正月イベント
const NY_BG = "linear-gradient(160deg, #0b1d51, #b91c1c 55%, #f59e0b)";
const NY_SKINS = [
  ["ev-ny-bg", "40福"],
  ["ev-ny-fx", "80福"],
  ["ev-ny-snd", "100福"],
].map(([id, at]) => ({ skin: SKINS.find((s) => s.id === id), at }));
const omikujiHtml = `<div style="display:flex;flex-direction:column;align-items:center;gap:14px">
  <div class="pop" style="width:230px;padding:18px 0;background:#fffbeb;display:flex;flex-direction:column;align-items:center;gap:4px;transform:rotate(-4deg)">
    <span style="font-size:22px;color:#b91c1c">おみくじ</span>
    <span style="font-size:86px;line-height:1;color:#b91c1c;writing-mode:vertical-rl">大吉</span>
    <span style="font-size:22px">+5福</span>
  </div>
  <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px">${Array.from({ length: 10 }, (_, i) => `<span class="emoji" style="font-size:34px;${i < 7 ? "" : "filter:grayscale(1);opacity:.35"}">🏮</span>`).join("")}</div>
</div>`;
const newYearEventHtml = page(`
  <div style="display:flex;align-items:center;justify-content:space-between">
    <img class="logo" src="${logo}">
    <span class="pop" style="padding:6px 18px;font-size:24px;background:#ef4444;color:#fff">1/1(金)〜1/7(木)</span>
  </div>
  <span class="title" style="margin-top:6px"><span class="emoji">⛩️</span> お正月イベント開催!</span>
  <div style="flex:1;display:flex;gap:40px;align-items:center;margin-top:8px">
    ${omikujiHtml}
    <div style="flex:1;display:flex;flex-direction:column;gap:14px">
      <span class="sub" style="font-size:34px">「おみくじで福あつめ」</span>
      ${step("🎮", "遊ぶたびにおみくじを1回引ける")}
      ${step("🎍", "元日(1/1)はもらえる福が <span style='color:#dc2626'>2倍!</span>")}
      ${step("🎁", "限定スキン <span style='color:#dc2626'>3種</span> がもらえる!")}
    </div>
  </div>`, NY_BG);
const newYearSkinsHtml = page(`
  <div style="display:flex;align-items:center;justify-content:space-between">
    <img class="logo" src="${logo}">
    <span class="pop" style="padding:6px 18px;font-size:24px;background:#f59e0b;color:#fff">期間限定・ガチャには出ません</span>
  </div>
  <span class="title" style="margin-top:6px"><span class="emoji">🎁</span> お正月限定スキン 3種!</span>
  <div style="flex:1;display:grid;grid-template-columns:repeat(3,1fr);gap:28px;margin-top:22px">
    ${NY_SKINS.map(({ skin, at }) => `<div style="display:flex;flex-direction:column;gap:12px">
      <span class="pop" style="align-self:center;padding:4px 18px;font-size:24px;background:#fde047">⛩️ ${at}</span>
      <div class="pop" style="flex:1;overflow:hidden;display:flex;flex-direction:column">
        <div style="flex:1;border-bottom:4px solid #1a1033">${swatch(skin).replace("font-size:46px", "font-size:72px")}</div>
        <div style="padding:10px 14px;display:flex;flex-direction:column;gap:4px">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="background:${RARITY_COLOR.SSR};border:3px solid #1a1033;border-radius:8px;padding:0 8px;font-size:18px;color:#fff;-webkit-text-stroke:1px #1a1033;paint-order:stroke fill">SSR</span>
            <span style="font-size:17px;color:#64748b">${CATEGORY[skin.category]}</span>
          </div>
          <span style="font-size:${skin.name.length > 8 ? 26 : 32}px;white-space:nowrap">${skin.name}</span>
          <span style="font-size:18px;color:#047857">${PERK_LABEL[skin.perk]} +${perkPercent(skin, 1)}%〜</span>
        </div>
      </div>
    </div>`).join("")}
  </div>
  <div class="sub" style="margin-top:16px;text-align:center">福を100集めて開運しよう!1/7(木)まで</div>`, NY_BG);

// SNS で共有したときのカード(1200×630)
const swipeCard = `<div style="position:relative;width:380px;display:flex;flex-direction:column;align-items:center;gap:26px">
  <div class="pop" style="width:300px;padding:22px 0;display:flex;flex-direction:column;align-items:center;gap:6px;transform:rotate(-6deg) translateX(-20px)">
    <span style="font-size:52px">negotiate</span>
  </div>
  <span class="emoji" style="position:absolute;left:250px;top:70px;font-size:64px">👆</span>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;width:100%;font-size:28px;text-align:center">
    <span class="pop" style="padding:16px 0;background:#3ee6c1">交渉する ✨</span>
    <span class="pop" style="padding:16px 0">出席する</span>
    <span class="pop" style="padding:16px 0">延期する</span>
    <span class="pop" style="padding:16px 0">承認する</span>
  </div>
  <span class="emoji" style="position:absolute;right:-30px;top:-50px;font-size:80px;transform:rotate(14deg)">🔥</span>
</div>`;
const ogHtml = page(`
  <div style="height:100%;display:flex;align-items:center;gap:56px;padding:0 20px">
    <div style="flex:1;display:flex;flex-direction:column;gap:22px">
      <img src="${logo}" style="width:470px">
      <span class="title" style="font-size:60px">スワイプで<br>TOEIC英単語</span>
      <span class="sub" style="font-size:30px">派手な演出で脳汁ドバドバ<span class="emoji">🧠💥</span></span>
      <div style="display:flex;gap:12px;font-size:24px">
        <span class="pop" style="padding:4px 16px;background:#ffd23f">無料</span>
        <span class="pop" style="padding:4px 16px">ガチャ・イベント</span>
        <span class="pop" style="padding:4px 16px">忘却曲線で復習</span>
      </div>
    </div>
    ${swipeCard}
  </div>`, undefined, 630);
const inviteHtml = page(`
  <div style="height:100%;display:flex;align-items:center;gap:56px;padding:0 20px">
    <div style="flex:1;display:flex;flex-direction:column;gap:22px">
      <img src="${logo}" style="width:400px">
      <span class="title" style="font-size:62px"><span class="emoji">💌</span> 招待が<br>届きました!</span>
      <span class="pop" style="align-self:flex-start;padding:10px 22px;font-size:30px;white-space:nowrap;background:#ffd23f">参加すると <span class="emoji">💎</span>ジェム${INVITE_GEMS}個 プレゼント</span>
      <span class="sub" style="font-size:28px">スワイプで覚えるTOEIC英単語アプリ</span>
    </div>
    ${swipeCard}
  </div>`, undefined, 630);

// CHROMIUM_PATH があればそのブラウザを使う(e2e と同じ)
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const tab = await browser.newPage({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 1 });
// [名前, HTML, 書き出し先, 高さ]
const ALL = [
  ["2026-12-new-skins", skinsHtml],
  ["2026-12-skin-level10", levelHtml],
  ["2026-12-xmas-event", xmasEventHtml],
  ["2026-12-xmas-skins", xmasSkinsHtml],
  ["2027-01-newyear-event", newYearEventHtml],
  ["2027-01-newyear-skins", newYearSkinsHtml],
  ["og", ogHtml, "app/opengraph-image.png", 630],
  ["og-invite", inviteHtml, "app/invite/[code]/opengraph-image.png", 630],
];
// 名前を渡すとその画像だけ作る(例: node scripts/promo/render.mjs 2026-12-xmas-event)
const only = process.argv.slice(2);
for (const [name, html, out = `promo/${name}.png`, height = 675] of ALL.filter(([name]) => only.length === 0 || only.includes(name))) {
  await tab.setViewportSize({ width: 1200, height });
  await tab.setContent(html, { waitUntil: "networkidle" });
  await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ path: join(ROOT, out) });
  console.log(out);
}
await browser.close();
