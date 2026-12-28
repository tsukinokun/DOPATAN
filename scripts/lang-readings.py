# 韓国語・中国語の単語の読みを作る(カードで単語の下に出す)
#
#   python3 -m venv .venv && .venv/bin/pip install pypinyin
#   .venv/bin/python scripts/lang-readings.py && node scripts/add-lang.mjs
#
# 中国語は声調記号付きのピンイン(pypinyin。熟語の読み分けは pypinyin の辞書に任せる)。音節は空けずにつなぐ。
# 韓国語は改訂ローマ字表記(国語のローマ字表記法)。発音どおりに書く決まりなので、下の korean() で
#   連音化(받침が次の母音へ移る)・ㅎの激音化と脱落・鼻音化・流音化・口蓋音化 を反映してから字に直す
#   (例: 회의 → hoeui、같이 → gachi、국물 → gungmul、관리 → gwalli、좋다 → jota)。
#   濃音化は表記に出さない決まりなので扱わない。空白で区切られた語はそれぞれ別に変える。
# 読む表は scripts/langs/more-*.txt(列: 英単語のID|スペイン語|例文|韓国語|例文|中国語|例文)。
# 出力: scripts/langs/readings.json({ "ko-meeting-1": "hoeui", "zh-meeting-1": "huìyì", ... })
import json
from pathlib import Path

from pypinyin import Style, lazy_pinyin

ROOT = Path(__file__).resolve().parent.parent
DIR = ROOT / "scripts" / "langs"

INITIALS = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"
VOWELS = ["a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i"]
# 받침(終声)。2つの字を持つ받침は (前, 後)
FINALS = ["", "ㄱ", "ㄲ", "ㄱㅅ", "ㄴ", "ㄴㅈ", "ㄴㅎ", "ㄷ", "ㄹ", "ㄹㄱ", "ㄹㅁ", "ㄹㅂ", "ㄹㅅ", "ㄹㅌ", "ㄹㅍ", "ㄹㅎ",
          "ㅁ", "ㅂ", "ㅂㅅ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"]
ROMAN_INITIAL = {"ㄱ": "g", "ㄲ": "kk", "ㄴ": "n", "ㄷ": "d", "ㄸ": "tt", "ㄹ": "r", "ㅁ": "m", "ㅂ": "b", "ㅃ": "pp", "ㅅ": "s",
                 "ㅆ": "ss", "ㅇ": "", "ㅈ": "j", "ㅉ": "jj", "ㅊ": "ch", "ㅋ": "k", "ㅌ": "t", "ㅍ": "p", "ㅎ": "h"}
ROMAN_FINAL = {"": "", "ㄱ": "k", "ㄴ": "n", "ㄷ": "t", "ㄹ": "l", "ㅁ": "m", "ㅂ": "p", "ㅇ": "ng"}
# 子音の前と語末で、받침は7つの音のどれかになる
NEUTRAL = {"ㄱ": "ㄱ", "ㄲ": "ㄱ", "ㅋ": "ㄱ", "ㄱㅅ": "ㄱ", "ㄹㄱ": "ㄱ", "ㄴ": "ㄴ", "ㄴㅈ": "ㄴ", "ㄷ": "ㄷ", "ㅅ": "ㄷ",
           "ㅆ": "ㄷ", "ㅈ": "ㄷ", "ㅊ": "ㄷ", "ㅌ": "ㄷ", "ㄹ": "ㄹ", "ㄹㅂ": "ㄹ", "ㄹㅅ": "ㄹ", "ㄹㅌ": "ㄹ", "ㄹㅁ": "ㅁ",
           "ㅁ": "ㅁ", "ㅂ": "ㅂ", "ㅍ": "ㅂ", "ㅂㅅ": "ㅂ", "ㄹㅍ": "ㅂ", "ㅇ": "ㅇ", "": ""}
ASPIRATE = {"ㄱ": "ㅋ", "ㄷ": "ㅌ", "ㅈ": "ㅊ", "ㅂ": "ㅍ"}


def korean_word(word: str) -> str:
    # 音節を [初声, 母音, 받침] に分ける
    syl = []
    for ch in word:
        n = ord(ch) - 0xAC00
        syl.append([INITIALS[n // 588], (n % 588) // 28, FINALS[n % 28]])
    for i, s in enumerate(syl):
        nxt = syl[i + 1] if i + 1 < len(syl) else None
        fin = s[2]
        if nxt and nxt[0] == "ㅇ" and fin not in ("", "ㅇ"):
            # 連音化: 받침(2字なら後ろの字)が次の音節の初声になる。ㅎ は発音しない
            if fin == "ㅎ":
                s[2] = ""
            elif fin in ("ㄴㅎ", "ㄹㅎ"):
                s[2], nxt[0] = "", fin[0]
            elif len(fin) == 2:
                s[2], nxt[0] = fin[0], fin[1]
            else:
                s[2], nxt[0] = "", fin
            # 口蓋音化: ㄷ・ㅌ + 이 → 지・치
            if VOWELS[nxt[1]] == "i" and nxt[0] in ("ㄷ", "ㅌ"):
                nxt[0] = "ㅈ" if nxt[0] == "ㄷ" else "ㅊ"
            continue
        if fin.endswith("ㅎ"):
            rest = fin[:-1]
            if nxt and nxt[0] in ASPIRATE and nxt[0] != "ㅂ":
                nxt[0] = ASPIRATE[nxt[0]]  # 좋고 → 조코
            elif nxt and nxt[0] == "ㄴ" and not rest:
                rest = "ㄴ"  # 놓는 → 논는
            s[2] = rest
            continue
        s[2] = NEUTRAL[fin]
        if nxt and nxt[0] == "ㅎ" and s[2] in ASPIRATE:
            s[2], nxt[0] = "", ASPIRATE[s[2]]  # 축하 → 추카、입학 → 이팍
    # 鼻音化・流音化
    for i in range(len(syl) - 1):
        s, nxt = syl[i], syl[i + 1]
        if nxt[0] == "ㄹ" and s[2] in ("ㅁ", "ㅇ", "ㄱ", "ㅂ"):
            nxt[0] = "ㄴ"  # 심리 → 심니、국립 → 국닙 → 궁닙
        if nxt[0] in ("ㄴ", "ㅁ"):
            s[2] = {"ㄱ": "ㅇ", "ㄷ": "ㄴ", "ㅂ": "ㅁ"}.get(s[2], s[2])
        if (s[2], nxt[0]) in (("ㄴ", "ㄹ"), ("ㄹ", "ㄴ")):
            s[2], nxt[0] = "ㄹ", "ㄹ"  # 관리 → 괄리、설날 → 설랄
    out = ""
    for i, (ini, vow, fin) in enumerate(syl):
        prev_l = i > 0 and syl[i - 1][2] == "ㄹ"
        out += ("l" if ini == "ㄹ" and prev_l else ROMAN_INITIAL[ini]) + VOWELS[vow] + ROMAN_FINAL[fin]
    return out


def korean(text: str) -> str:
    return " ".join(korean_word(w) for w in text.split())


def chinese(text: str) -> str:
    return "".join(lazy_pinyin(text, style=Style.TONE))


if __name__ == "__main__":
    checks = {"회의": "hoeui", "같이": "gachi", "국물": "gungmul", "관리": "gwalli", "좋다": "jota", "설날": "seollal",
              "합리적": "hamnijeok", "올리다": "ollida", "심리": "simni", "닭": "dak", "읽다": "ikda", "앉아": "anja",
              "많이": "mani", "축하": "chuka", "신라": "silla", "재생 에너지": "jaesaeng eneoji", "값": "gap", "없어요": "eopseoyo"}
    for k, v in checks.items():
        assert korean(k) == v, (k, korean(k), v)
    readings = {}
    for table in sorted(DIR.glob("more-*.txt")):
        for line in table.read_text("utf8").splitlines():
            if not line.strip() or line.startswith("#"):
                continue
            cols = [c.strip() for c in line.split("|")]
            readings[f"ko-{cols[0]}"] = korean(cols[3])
            readings[f"zh-{cols[0]}"] = chinese(cols[5])
    out = DIR / "readings.json"
    out.write_text(json.dumps(dict(sorted(readings.items())), ensure_ascii=False, indent=0) + "\n", "utf8")
    print(f"{out.relative_to(ROOT)}: {len(readings)}語")
