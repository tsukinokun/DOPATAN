// 例文に見出し語が出てくるかの判定(scripts/check-examples.mjs と lib/wordData.test.ts で使う)。
// 活用・格変化があるので、言語ごとに語尾を外した語幹で、ゆるめに調べる。

/** 熟語のうち、それだけでは中身を表さない語(軽い動詞・前置詞・冠詞など) */
const LIGHT = {
  tr: new Set(["etmek", "olmak", "yapmak", "vermek", "almak", "bir", "ve", "ile", "için", "kalmak", "gelmek", "çıkmak", "tutmak", "bulunmak", "durmak", "girmek", "koymak", "atmak"]),
  ru: new Set(["в", "на", "с", "по", "к", "о", "за", "из", "до", "от", "и", "не", "под", "для", "при", "быть"]),
  es: new Set(["el", "la", "los", "las", "de", "a", "en", "un", "una", "al", "del", "por", "para", "con", "y", "se", "hacer", "dar", "tener", "estar", "ser", "poner", "sin", "lo"]),
  ko: new Set(["하다", "되다", "있다", "없다", "주다", "받다", "가다", "오다", "보다", "있는", "없는", "에", "을", "를"]),
};

// トルコ語の I/ı は toLowerCase で i になるので、ı も i にそろえる
const fold = (s) => s.replace(/ı/g, "i").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC");

/** 1語の語幹(例文に出てくるはずの先頭部分) */
function stem(lang, token) {
  const t = fold(token);
  switch (lang) {
    case "tr":
      // 語幹の最後の母音は活用で変わる(budamak → buduyor)ので、長くても4文字まで
      return t.replace(/(mek|mak)$/, "").slice(0, Math.max(3, Math.min(4, t.length - 2)));
    case "es":
      return t.replace(/(arse|erse|irse|ar|er|ir)$/, "").slice(0, 3);
    case "ru":
      return t.replace(/(ся|сь)$/, "").slice(0, Math.min(4, Math.max(3, t.length - 2)));
    case "ko": {
      // 活用で語幹の終わりが変わる(가벼운 → 가볍습니다、팔다 → 팝니다)ので、最初の1音節だけを見る
      const s = t.replace(/(하다|되다|시키다|스럽다|적인|적|한|된|하는|인|의|다)$/, "");
      return s.slice(0, 1) || t.slice(0, 1);
    }
    default:
      return t;
  }
}

/**
 * 例文に見出し語が出てくるか。
 * 中国語は見出し語の字がすべて例文にあれば良い(离合詞「打了个电话」のように間に字が入るため)。
 * 日本語は、漢字があれば先頭の漢字の並び、かなだけなら最後の1字(活用する所)を除いたものを探す。
 * ほかの言語は、熟語の中身の語(LIGHT 以外)のどれか1つの語幹があれば良い。
 */
export function exampleHasWord(w) {
  const ex = fold(w.example.en);
  // 形容詞・副詞の「的・地」、状態の「着」は例文では落ちることが多いので外す
  if (w.lang === "zh") return [...w.word.replace(/(的|地|着)$/, "")].every((ch) => ex.includes(ch));
  if (w.lang === "ja") {
    // 漢字のかたまり・カタカナのかたまり(2文字以上)のどれかが例文にあれば良い(電子メール → メール)
    const runs = w.word.match(/[\u4e00-\u9fff々]+|[\u30a0-\u30ffー]{2,}/g);
    if (runs) return runs.some((r) => ex.includes(r));
    const kana = w.word.replace(/(する|させる|される)$/, "");
    return ex.includes(kana.length <= 2 ? kana : kana.slice(0, kana.length - 1));
  }
  const light = LIGHT[w.lang] ?? new Set();
  const tokens = w.word.split(/[ \-']/).filter((t) => t && !light.has(fold(t)));
  const content = tokens.length ? tokens : w.word.split(/[ \-']/);
  return content.some((t) => ex.includes(stem(w.lang, t)));
}

/** 例文に見出し語が出てこない単語 */
export function exampleMisses(words) {
  return words.filter((w) => !exampleHasWord(w));
}
