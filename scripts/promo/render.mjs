// X(旧Twitter)用の告知画像を作る: node scripts/promo/render.mjs
//
// スキンの色・模様・絵文字は lib/skins.ts から読むので、アプリの見た目とそろう。
// 1200×675(X のタイムラインで切れない 16:9)の PNG を promo/ に書き出す。
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LEVEL_COPIES, MAX_SKIN_LEVEL, PERK_LABEL, perkPercent, SKINS } from "../../lib/skins.ts";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = new URL("../..", import.meta.url).pathname;
const logo = `data:image/svg+xml;base64,${readFileSync(join(ROOT, "public", "logo.svg")).toString("base64")}`;

const NEW_SKINS = ["bg-pancake", "bg-strawberry", "bg-jungle", "bg-sweets", "fx-ramen", "fx-cats", "fx-penguin", "fx-panda", "snd-chick"];
const RARITY_COLOR = { N: "#e2e8f0", R: "#7dd3fc", SR: "#c4b5fd", SSR: "linear-gradient(90deg,#ff3d7f,#ffd23f,#3ee6c1,#2ec5ff)" };
const CATEGORY = { background: "背景", effect: "エフェクト", sound: "効果音" };

const page = (body) => `<!doctype html><html lang="ja"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@800;900&display=block" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 675px; overflow: hidden; font-family: "M PLUS Rounded 1c", "Noto Color Emoji", sans-serif; font-weight: 900; color: #1a1033;
    background: linear-gradient(135deg, #7b2ff7, #f107a3 55%, #ff9a3c); position: relative; }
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
  return `<div style="height:100%;display:grid;place-items:center;background:#e0e7ff"><span class="emoji" style="font-size:46px">🐤🔊</span></div>`;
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

// CHROMIUM_PATH があればそのブラウザを使う(e2e と同じ)
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const tab = await browser.newPage({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 1 });
for (const [name, html] of [["2026-12-new-skins", skinsHtml], ["2026-12-skin-level10", levelHtml]]) {
  await tab.setContent(html, { waitUntil: "networkidle" });
  await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ path: join(ROOT, "promo", `${name}.png`) });
  console.log(`promo/${name}.png`);
}
await browser.close();
