# 日本語の単語の表の下書きを作る(段階3で1回だけ使った。表はそのあと全部を目で見直して手で直してあるので、もう一度実行すると直した分が消える)
#
#   python3 -m venv .venv && .venv/bin/pip install fugashi unidic-lite
#   .venv/bin/python scripts/ja-words.py
#
# 見出し語は、英単語データの和訳(ja)の最初の語(「・」「、」の前。かっこの注と「〜」は外す)。
# 読みは UniDic(fugashi + unidic-lite)で出し、ひらがなにする(カタカナだけの語はそのまま)。
# 出力: scripts/langs/ja-01.txt …(列: 英単語のID|見出し語|読み。1ファイル500行)
import json
import re
from pathlib import Path

import fugashi

ROOT = Path(__file__).resolve().parent.parent
tagger = fugashi.Tagger()


def hira(s: str) -> str:
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def headword(gloss: str) -> str:
    g = re.sub(r"[((][^))]*[))]", "", gloss)
    g = re.split(r"[・、,，/／]", g)[0]
    return g.replace("〜", "").replace("~", "").strip()


def reading(word: str) -> str:
    if re.fullmatch(r"[ァ-ヺー]+", word):
        return word
    out = []
    for tok in tagger(word):
        kana = tok.feature.kana if tok.feature.kana and tok.feature.kana != "*" else tok.surface
        out.append(hira(kana))
    return "".join(out)


words = []
for band in ["600", "730", "860", "990"]:
    words += json.loads((ROOT / "data" / "words" / f"{band}.json").read_text())
rows = []
for w in words:
    h = headword(w["ja"])
    rows.append(f"{w['id']}|{h}|{reading(h)}")
for i in range(0, len(rows), 500):
    (ROOT / "scripts" / "langs" / f"ja-{i // 500 + 1:02d}.txt").write_text(
        "# 英単語のID|見出し語|読み(ひらがな。カタカナだけの語はカタカナ)\n" + "\n".join(rows[i : i + 500]) + "\n"
    )
print(len(rows))
