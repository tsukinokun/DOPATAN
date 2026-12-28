# 英語以外の単語を、その言語でのよく使われる順に4段階(入門・初級・中級・上級)に分ける
#
#   python3 -m venv .venv && .venv/bin/pip install wordfreq jieba "wordfreq[mecab]"
#   .venv/bin/python scripts/lang-levels.py && node scripts/add-lang.mjs
#
# 頻度は wordfreq(各言語のウェブ・字幕・ニュースなどから集めた頻度)の Zipf 値を使う。
# 熟語は wordfreq が熟語全体の頻度を出すので、それをそのまま使う(中国語は jieba で語に区切って同じように出す)。
# 日本語は wordfreq が MeCab(ipadic)で語に区切って出す。
# 韓国語だけは wordfreq が MeCab を要るので、wordfreq の頻度表を直接引く(korean_frequency)。
# 各段階の語数は、英語(TOEIC の 600/730/860/990点)と同じ割合にする。
# 頻度が同じ単語は ID の順に並べるので、何度実行しても同じ結果になる。
# 出力: scripts/langs/levels.json({ "tr-budget-1": 600, ... }。600=入門 … 990=上級)
import json
import math
from pathlib import Path

from wordfreq import get_frequency_dict, zipf_frequency

ROOT = Path(__file__).resolve().parent.parent
WORDS = ROOT / "data" / "words"
BANDS = [600, 730, 860, 990]
LANGS = ["tr", "ru", "es", "ko", "zh", "ja"]

# 韓国語の頻度表は形態素(名詞・語幹・語尾など)に分かれている。
# 単語は「語尾を外した形」をいくつか試し、それぞれを表にある形態素へ左から最長一致で分けて、
# wordfreq と同じく 1/頻度 を足して逆数にする(区切りを推測した数だけ 1/10 にする)。一番高い頻度を使う。
KO_ENDINGS = ["시키다", "당하다", "스럽다", "하다", "되다", "받다", "롭다", "이다", "적인", "적으로", "하게", "해", "한", "된",
              "인", "의", "적", "히", "다", "는", "은", "을", "를", "에서", "에", "으로", "로", "게", "들"]
_ko = None


def _ko_part(text: str) -> float:
    pieces, i = [], 0
    while i < len(text):
        for j in range(len(text), i, -1):
            if text[i:j] in _ko:
                pieces.append(_ko[text[i:j]])
                i = j
                break
        else:
            return 0.0
    return 1 / sum(1 / p for p in pieces) / 10 ** (len(pieces) - 1)


def korean_frequency(word: str) -> float:
    global _ko
    if _ko is None:
        _ko = get_frequency_dict("ko")
    freqs = []
    for token in word.split():
        forms = [token] + [token[: -len(e)] for e in KO_ENDINGS if token.endswith(e) and len(token) > len(e)]
        freqs.append(max(_ko_part(f) for f in forms))
    if 0.0 in freqs:
        return 0.0
    f = 1 / sum(1 / x for x in freqs)
    return round(math.log10(f * 1e9), 2)


def frequency(word: str, lang: str) -> float:
    return korean_frequency(word) if lang == "ko" else zipf_frequency(word, lang)


english_counts = [len(json.loads((WORDS / f"{b}.json").read_text("utf8"))) for b in BANDS]
english_total = sum(english_counts)

levels = {}
for lang in LANGS:
    words = json.loads((WORDS / f"{lang}.json").read_text("utf8"))
    ranked = sorted(words, key=lambda w: (-frequency(w["word"], lang), w["id"]))
    # 英語と同じ割合で区切る(端数は最後の段階に入れる)
    bounds, acc = [], 0
    for count in english_counts[:-1]:
        acc += count
        bounds.append(round(len(ranked) * acc / english_total))
    for i, w in enumerate(ranked):
        levels[w["id"]] = BANDS[sum(1 for b in bounds if i >= b)]

out = ROOT / "scripts" / "langs" / "levels.json"
out.write_text(json.dumps(dict(sorted(levels.items())), ensure_ascii=False, indent=0) + "\n", "utf8")
print(f"{out.relative_to(ROOT)}: {len(levels)}語")
