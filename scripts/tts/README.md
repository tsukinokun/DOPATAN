# 発音音声の作り方

[Kokoro-82M](https://github.com/hexgrad/kokoro)(Apache-2.0)の ONNX 版(`kokoro-onnx`)で、単語ごとの mp3 を `public/audio/` に作ります。
すでにあるファイルは作り直さないので、単語を増やしたら同じ手順をもう一度実行するだけです。

```bash
python3 -m venv .venv-tts
.venv-tts/bin/pip install kokoro-onnx soundfile

mkdir -p models && cd models
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
cd ..

.venv-tts/bin/python scripts/tts/generate.py --models models
```

- 声は `af_heart`(米国英語)、速さ 0.9 です。`--voice` と `--force` で変えて作り直せます。
- ffmpeg で前後の無音を切り、音量をそろえて 24kbps のモノラル mp3 にします(1語あたり約4KB)。
- ファイル名の決め方は `lib/fx/audio.ts` の `audioFileName` と同じです。

## 英語以外の言語

`scripts/tts/generate_langs.py` で、韓国語・日本語・中国語・スペイン語・ロシア語・トルコ語の単語ごとの mp3 を `public/audio/<言語>/<ハッシュ>.mp3` に作ります。
ブラウザの読み上げに頼らないので、声の入っていないパソコンでも発音が鳴ります(ファイルが無い・読めないときだけ、ブラウザの読み上げを使います)。

| 言語 | モデル | ライセンス |
| --- | --- | --- |
| 中国語 | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) の `zm_yunjian`(読みは misaki) | Apache-2.0 |
| 日本語 | Kokoro-82M の `jf_alpha`(読みのかなを読ませる) | Apache-2.0 |
| 韓国語・スペイン語 | [MeloTTS](https://github.com/myshell-ai/MeloTTS) | MIT |
| ロシア語 | [Piper](https://github.com/OHF-Voice/piper1-gpl) の `ru_RU-dmitri-medium` | 声のデータは CC0 |
| トルコ語 | Piper の [dcx514ai/piper-tr-turkish-tts-high](https://huggingface.co/dcx514ai/piper-tr-turkish-tts-high) | MIT |

声は、各言語20語を作って音声認識(Whisper large-v3-turbo)にかけ、聞き取れた割合が一番高いものを選びました
(中国語 17/20、スペイン語 20/20、韓国語 15/20、日本語 14/20。英語の Kokoro は 17/20)。
商用で使えないライセンスの声(Piper の tr_TR-dfki、ru_RU-ruslan など)は使っていません。

Piper は単語を1つだけ読ませると最初の音が弱くなります(зима が「има」に聞こえる)。
そこで「Это слово ○○.」「Bu kelime ○○.」と文で読ませ、Piper の音素ごとの長さ(アラインメント)を使って ○○ の部分だけを切り出しています。
これで、音声認識で聞き取れた割合はトルコ語が 4/15 → 10/15 になりました(ロシア語は 10/15 で、聞き間違いが軽くなりました)。

```bash
python3.11 -m venv .venv-tts-langs
.venv-tts-langs/bin/pip install torch torchaudio kokoro-onnx soundfile "misaki[zh,ja]" "piper-tts[alignment]"
git clone https://github.com/myshell-ai/MeloTTS.git && .venv-tts-langs/bin/pip install -e MeloTTS "numpy<2"
.venv-tts-langs/bin/python -m unidic download

cd models
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
curl -LO https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium.onnx
curl -LO https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium.onnx.json
curl -L -o tr-high.onnx https://huggingface.co/dcx514ai/piper-tr-turkish-tts-high/resolve/main/last.onnx
curl -L -o tr-high.onnx.json https://huggingface.co/dcx514ai/piper-tr-turkish-tts-high/resolve/main/last.onnx.json
cd ..

.venv-tts-langs/bin/python scripts/tts/generate_langs.py ja zh ru tr --models models
# MeloTTS は使うメモリが少しずつ増えるので、区切って何度も実行する(作り終えた語は飛ばす)
for i in $(seq 30); do .venv-tts-langs/bin/python scripts/tts/generate_langs.py ko es --models models --limit 150; done
```

- 読ませる文字は、日本語は読み(`ipa` に入れたかな)、ほかの言語は単語のつづりです。同じ文字の単語は1つのファイルを使います。
- ファイル名は、読ませる文字(UTF-8)の FNV-1a 32bit を16進8桁にしたものです。`lib/fx/audio.ts` の `voiceFileName` と同じ規則です。
- 英語と同じく、前後の無音を切り、音量をそろえた 24kbps のモノラル mp3 です。
