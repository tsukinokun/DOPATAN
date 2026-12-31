"""英語以外の単語の発音音声を作る(MeloTTS・Piper)。

使い方は scripts/tts/README.md を参照。
data/words/<言語>.json の単語ごとに public/audio/<言語>/<ハッシュ>.mp3 を作る。既にあるファイルは作り直さない。
読ませる文字は、日本語は読み(ipa に入れたかな)、ほかの言語は単語のつづり。
同じ文字の単語は1つのファイルを使う。

  中国語・日本語: Kokoro-82M(Apache-2.0)。英語の音声と同じモデル。読みは misaki で作る
  韓国語・スペイン語: MeloTTS(MIT)
  ロシア語: Piper の ru_RU-dmitri-medium(声のデータは CC0)
  トルコ語: Piper の dcx514ai/piper-tr-turkish-tts-high(MIT)
声は、音声認識(Whisper large-v3-turbo)で聞き取れた割合が一番高いものを選んだ(README を参照)
"""

import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

KOKORO = {"zh": "zm_yunjian", "ja": "jf_alpha"}
MELO = {"ko": "KR", "es": "ES"}
PIPER = {"ru": "ru_RU-dmitri-medium.onnx", "tr": "tr-high.onnx"}
# Piper で単語の前に置く言葉(「これは単語」)。読ませたあと、この部分は切り捨てる
CARRIER = {"ru": "Это слово", "tr": "Bu kelime"}


def voice_name(text: str) -> str:
    """アプリ側(lib/fx/audio.ts の voiceFileName)と同じ規則。UTF-8 の FNV-1a 32bit を16進8桁にする"""
    h = 0x811C9DC5
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def spoken(w: dict) -> str:
    """読ませる文字。lib/furigana.ts の kanaOf と同じ"""
    return w["ipa"] if w["lang"] == "ja" and w.get("ipa") else w["word"]


def to_mp3(wav: str, target: Path) -> None:
    """前後の無音を切り、音量をそろえ、24kbps のモノラル mp3 にする(英語の音声と同じ)"""
    target.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-loglevel", "error", "-y", "-i", wav,
            "-af", "silenceremove=start_periods=1:start_threshold=-50dB,areverse,"
            "silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-16:TP=-1.5",
            "-ac", "1", "-ar", "24000", "-b:a", "24k", str(target),
        ],
        check=True,
    )


def kokoro_engine(lang: str, models: Path, speed: float):
    import soundfile as sf
    from kokoro_onnx import Kokoro
    from misaki import ja, zh

    kokoro = Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))
    g2p = zh.ZHG2P() if lang == "zh" else ja.JAG2P()

    def run(text: str, wav: str) -> None:
        phonemes = g2p(text)
        phonemes = phonemes[0] if isinstance(phonemes, tuple) else phonemes
        samples, rate = kokoro.create(phonemes, voice=KOKORO[lang], speed=speed, is_phonemes=True)
        sf.write(wav, samples, rate)

    return run


def melo_engine(lang: str, speed: float):
    from melo.api import TTS

    model = TTS(language=MELO[lang], device="cpu")
    speaker = list(model.hps.data.spk2id.values())[0]
    return lambda text, wav: model.tts_to_file(text, speaker, wav, speed=speed, quiet=True)


def piper_engine(lang: str, models: Path, speed: float):
    """Piper は単語を1つだけ読ませると最初の音が弱くなる(зима が「има」に聞こえる)。
    そこで「これは単語 ○○」という文で読ませ、音素ごとの長さ(アラインメント)を使って ○○ の部分だけを切り出す"""
    import wave

    import numpy as np
    from piper import PiperVoice, SynthesisConfig

    voice = PiperVoice.load(str(models / PIPER[lang]), include_alignments=True)
    # Piper はもともと少しゆっくりなので、速さはそのまま
    config = SynthesisConfig(length_scale=1.0)
    carrier = CARRIER[lang]
    spaces = carrier.count(" ") + 1

    def run(text: str, wav: str) -> None:
        chunk = next(iter(voice.synthesize(f"{carrier} {text}.", syn_config=config, include_alignments=True)))
        # 前置きの単語の数だけ空白を数え、その後ろ(単語の最初の音)の位置を求める
        start, seen = 0, 0
        for a in chunk.phoneme_alignments:
            start += a.num_samples
            if a.phoneme == " ":
                seen += 1
                if seen == spaces:
                    break
        audio = chunk.audio_float_array[start:].copy()
        fade = int(0.01 * chunk.sample_rate)
        audio[:fade] *= np.linspace(0, 1, fade)
        with wave.open(wav, "wb") as f:
            f.setnchannels(1)
            f.setsampwidth(2)
            f.setframerate(chunk.sample_rate)
            f.writeframes((np.clip(audio, -1, 1) * 32767).astype(np.int16).tobytes())

    return run


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("langs", nargs="+", choices=sorted([*KOKORO, *MELO, *PIPER]))
    parser.add_argument("--models", default="models", help="Kokoro と Piper のモデルのあるフォルダ")
    parser.add_argument("--speed", type=float, default=0.9)
    parser.add_argument("--force", action="store_true", help="既にある音声も作り直す")
    parser.add_argument(
        "--limit", type=int, default=0,
        help="1回に作る数(MeloTTS は使うメモリが少しずつ増えるので、区切って何度も実行する)",
    )
    parser.add_argument("--prune", action="store_true", help="どの単語にも使われなくなった mp3 を消す")
    args = parser.parse_args()

    for lang in args.langs:
        words = json.loads((ROOT / "data" / "words" / f"{lang}.json").read_text())
        texts = sorted({spoken(w) for w in words})
        out_dir = ROOT / "public" / "audio" / lang
        if args.prune:
            used = {f"{voice_name(t)}.mp3" for t in texts}
            stale = [f for f in out_dir.glob("*.mp3") if f.name not in used]
            for f in stale:
                f.unlink()
            print(f"{lang}: 使われなくなった音声を {len(stale)} 件消しました", file=sys.stderr)
        todo = [t for t in texts if args.force or not (out_dir / f"{voice_name(t)}.mp3").exists()]
        if args.limit:
            todo = todo[: args.limit]
        print(f"{lang}: {len(todo)} / {len(texts)}", file=sys.stderr)
        if not todo:
            continue
        models = Path(args.models)
        if lang in KOKORO:
            speak = kokoro_engine(lang, models, args.speed)
        elif lang in MELO:
            speak = melo_engine(lang, args.speed)
        else:
            speak = piper_engine(lang, models, args.speed)
        for i, text in enumerate(todo, 1):
            with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
                speak(text, wav.name)
                to_mp3(wav.name, out_dir / f"{voice_name(text)}.mp3")
            if i % 100 == 0:
                print(f"{lang}: {i} / {len(todo)}", file=sys.stderr)


if __name__ == "__main__":
    main()
