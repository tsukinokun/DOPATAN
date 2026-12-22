# トルコ語・ロシア語の単語を、その言語でのよく使われる順に4段階(入門・初級・中級・上級)に分ける
#
#   python3 -m venv .venv && .venv/bin/pip install wordfreq
#   .venv/bin/python scripts/lang-levels.py && node scripts/add-lang.mjs
#
# 頻度は wordfreq(各言語のウェブ・字幕・ニュースなどから集めた頻度)の Zipf 値を使う。
# 熟語は wordfreq が熟語全体の頻度を出すので、それをそのまま使う。
# 各段階の語数は、英語(TOEIC の 600/730/860/990点)と同じ割合にする。
# 頻度が同じ単語は ID の順に並べるので、何度実行しても同じ結果になる。
# 出力: scripts/langs/levels.json({ "tr-budget-1": 600, ... }。600=入門 … 990=上級)
import json
from pathlib import Path

from wordfreq import zipf_frequency

ROOT = Path(__file__).resolve().parent.parent
WORDS = ROOT / "data" / "words"
BANDS = [600, 730, 860, 990]

english_counts = [len(json.loads((WORDS / f"{b}.json").read_text("utf8"))) for b in BANDS]
english_total = sum(english_counts)

levels = {}
for lang in ["tr", "ru"]:
    words = json.loads((WORDS / f"{lang}.json").read_text("utf8"))
    ranked = sorted(words, key=lambda w: (-zipf_frequency(w["word"], lang), w["id"]))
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
