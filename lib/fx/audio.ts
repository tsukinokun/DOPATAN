import { skinOf, type SoundLook } from "@/lib/skins";
import { langInfo, type Lang, type WordSense } from "@/lib/types";
import { kanaOf } from "@/lib/furigana";

/**
 * 効果音と BGM を Web Audio API で合成する(素材ファイル不要)。
 * 本番用の音源ができたら、ここを差し替える。
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let watching = false;

/**
 * 音を鳴らす AudioContext。アプリを裏に回して戻ると、iPhone などでは止まったまま
 * (suspended や interrupted)になったり、閉じられたり(closed)するので、使うたびに確かめて戻す。
 */
function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof window === "undefined") return null;
  if (ctx?.state === "closed") {
    // 閉じられたら作り直す。前のものに読み込んだ発音は使えないので、読み直す
    ctx = null;
    voiceCache.clear();
  }
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    watchResume();
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  return { ctx, out: master! };
}

/** 画面に戻ったときと、次にタップしたときに、止まった音を戻す(1回だけ登録する) */
function watchResume() {
  if (watching) return;
  watching = true;
  const wake = () => {
    if (ctx && ctx.state !== "running" && !document.hidden) audio();
  };
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("pageshow", wake);
  window.addEventListener("pointerdown", wake, { capture: true });
  window.addEventListener("keydown", wake, { capture: true });
}

/** ブラウザは操作の中でしか音を鳴らせないので、最初のタップで呼ぶ */
export function unlockAudio(): void {
  audio();
}

type ToneOptions = {
  freq: number;
  duration: number;
  type?: OscillatorType;
  volume?: number;
  delay?: number;
  slideTo?: number;
};

function tone({ freq, duration, type = "square", volume = 0.2, delay = 0, slideTo }: ToneOptions, out?: AudioNode) {
  const a = audio();
  if (!a) return;
  const start = a.ctx.currentTime + delay;
  const osc = a.ctx.createOscillator();
  const gain = a.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(out ?? a.out);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

const semitone = (base: number, steps: number) => base * Math.pow(2, steps / 12);

let soundLook: SoundLook = skinOf("sound", undefined).look;

/** 装備中の効果音セット(SkinApplier が設定する) */
export function setSoundSkin(look: SoundLook): void {
  soundLook = look;
}

/** 効果音を装備中の効果音セットの音色で鳴らす */
function play(options: ToneOptions) {
  const { wave, pitch, original, layer, sparkle } = soundLook;
  const freq = options.freq * pitch;
  const slideTo = options.slideTo && options.slideTo * pitch;
  tone({ ...options, freq, slideTo, type: original ? options.type : wave });
  if (layer) tone({ ...options, freq: freq * 2, slideTo: slideTo && slideTo * 2, type: layer, volume: (options.volume ?? 0.2) * 0.35 });
  if (sparkle) tone({ ...options, freq: freq * 3, type: "sine", volume: (options.volume ?? 0.2) * 0.25, delay: (options.delay ?? 0) + 0.04 });
}

export const sfx = {
  /** コンボが続くほど音程が上がる */
  correct(combo: number) {
    const base = semitone(660, Math.min(combo, 24));
    play({ freq: base, duration: 0.12, type: "square", volume: 0.15 });
    play({ freq: base * 1.5, duration: 0.18, type: "triangle", volume: 0.2, delay: 0.07 });
  },
  wrong() {
    play({ freq: 220, duration: 0.3, type: "sawtooth", volume: 0.18, slideTo: 90 });
  },
  pickup() {
    play({ freq: 520, duration: 0.06, type: "sine", volume: 0.12, slideTo: 780 });
  },
  intro() {
    [0, 4, 7, 12].forEach((s, i) =>
      play({ freq: semitone(523, s), duration: 0.15, type: "triangle", volume: 0.18, delay: i * 0.06 }),
    );
  },
  comboMilestone() {
    [0, 4, 7, 12, 16].forEach((s, i) =>
      play({ freq: semitone(784, s), duration: 0.12, type: "square", volume: 0.12, delay: i * 0.05 }),
    );
  },
  fever() {
    for (let i = 0; i < 12; i++) {
      play({ freq: semitone(440, i * 2), duration: 0.1, type: "square", volume: 0.14, delay: i * 0.035 });
    }
    play({ freq: 1760, duration: 0.6, type: "sawtooth", volume: 0.1, delay: 0.42 });
  },
  countdown(final: boolean) {
    play({ freq: final ? 1320 : 660, duration: final ? 0.4 : 0.15, type: "square", volume: 0.18 });
  },
  timeUp() {
    [12, 7, 4, 0].forEach((s, i) =>
      play({ freq: semitone(523, s), duration: 0.22, type: "square", volume: 0.16, delay: i * 0.12 }),
    );
  },
  /** ボタンやリンクを押したときの軽い音 */
  tap() {
    play({ freq: 880, duration: 0.05, type: "triangle", volume: 0.1, slideTo: 1175 });
  },
  /** 戻るボタン(下がる音) */
  back() {
    play({ freq: 784, duration: 0.07, type: "triangle", volume: 0.1, slideTo: 523 });
  },
  /** オン・オフの切り替え。オンは上がる2音、オフは下がる2音 */
  toggle(on: boolean) {
    const [a, b] = on ? [659, 988] : [659, 440];
    play({ freq: a, duration: 0.05, type: "square", volume: 0.07 });
    play({ freq: b, duration: 0.08, type: "square", volume: 0.07, delay: 0.05 });
  },
  /** ハンコを押す音(低い「ドン」と高い「キラッ」) */
  stamp() {
    play({ freq: 140, duration: 0.12, type: "square", volume: 0.2, slideTo: 60 });
    [0, 7, 12].forEach((st, i) =>
      play({ freq: semitone(1047, st), duration: 0.1, type: "triangle", volume: 0.12, delay: 0.1 + i * 0.05 }),
    );
  },
  coin() {
    play({ freq: 988, duration: 0.08, type: "square", volume: 0.12 });
    play({ freq: 1319, duration: 0.25, type: "square", volume: 0.12, delay: 0.08 });
  },
};

/** 簡単なループ BGM。フィーバー中はテンポと音程を上げる */
export class Bgm {
  private timer: ReturnType<typeof setInterval> | null = null;
  private stepIndex = 0;
  private fever = false;
  private gain: GainNode | null = null;

  private static readonly BASS = [0, 0, 7, 0, 5, 5, 3, 5];
  private static readonly LEAD = [12, 15, 19, 15, 17, 19, 22, 19];

  start() {
    const a = audio();
    if (!a || this.timer) return;
    // 音の出力先は、作り直した AudioContext のものを使う
    this.gain?.disconnect();
    this.gain = a.ctx.createGain();
    this.gain.gain.value = 0.35;
    this.gain.connect(a.out);
    this.schedule();
  }

  setFever(on: boolean) {
    if (this.fever === on) return;
    this.fever = on;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      this.schedule();
    }
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.gain?.disconnect();
    this.gain = null;
  }

  private schedule() {
    const interval = this.fever ? 125 : 180;
    this.timer = setInterval(() => this.tick(), interval);
  }

  private tick() {
    if (!this.gain) return;
    // 鳴らしている間に AudioContext が作り直されたら、出力先も作り直す
    const a = audio();
    if (a && this.gain.context !== a.ctx) {
      this.gain.disconnect();
      this.gain = a.ctx.createGain();
      this.gain.gain.value = 0.35;
      this.gain.connect(a.out);
    }
    const i = this.stepIndex++ % Bgm.BASS.length;
    const root = this.fever ? 220 : 165;
    tone({ freq: semitone(root / 2, Bgm.BASS[i]), duration: 0.16, type: "triangle", volume: 0.3 }, this.gain);
    if (this.fever || i % 2 === 0) {
      tone({ freq: semitone(root, Bgm.LEAD[i]), duration: 0.1, type: "square", volume: 0.08 }, this.gain);
    }
  }
}

/** scripts/tts/generate.py の audio_name と同じ規則 */
export function audioFileName(word: string): string {
  return word
    .toLowerCase()
    .replace(/é/g, "e")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * 英語以外の発音ファイルの名前。読ませる文字(UTF-8)の FNV-1a 32bit を16進8桁にしたもの。
 * scripts/tts/generate_langs.py の voice_name と同じ規則
 */
export function voiceFileName(text: string): string {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** 発音ファイルの場所。英語は public/audio/<つづり>.mp3、ほかの言語は public/audio/<言語>/<ハッシュ>.mp3 */
export function voicePath(text: string, lang: Lang = "en"): string {
  return lang === "en" ? `/audio/${audioFileName(text)}.mp3` : `/audio/${lang}/${voiceFileName(text)}.mp3`;
}

/** 読み込んだ発音(失敗したものは null を覚えておき、読み上げ機能に任せる) */
const voiceCache = new Map<string, Promise<AudioBuffer | null>>();

function loadVoice(text: string, lang: Lang): Promise<AudioBuffer | null> {
  const a = audio();
  if (!a) return Promise.resolve(null);
  const path = voicePath(text, lang);
  let buffer = voiceCache.get(path);
  if (!buffer) {
    buffer = fetch(path)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
      .then((data) => a.ctx.decodeAudioData(data))
      .catch(() => null);
    voiceCache.set(path, buffer);
  }
  return buffer;
}

/** 次に出す単語の発音を先に読み込んでおく */
export function preloadVoice(w: Pick<WordSense, "word" | "lang" | "ipa">): void {
  void loadVoice(kanaOf(w), w.lang ?? "en");
}

function speakWithBrowser(word: string, lang: Lang): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = langInfo(lang).speech;
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}

let currentVoice: AudioBufferSourceNode | null = null;

/** 単語の発音を再生する。日本語は読み(かな)を読ませる(漢字の読み違いを防ぐ) */
export function speakWord(w: Pick<WordSense, "word" | "lang" | "ipa">): void {
  speak(kanaOf(w), w.lang);
}

/** 発音を再生する。音声ファイルが無い・読み込めないときはブラウザの読み上げを使う */
export function speak(word: string, lang: Lang = "en"): void {
  void loadVoice(word, lang).then((buffer) => {
    const a = audio();
    if (!buffer || !a) {
      speakWithBrowser(word, lang);
      return;
    }
    currentVoice?.stop();
    const source = a.ctx.createBufferSource();
    source.buffer = buffer;
    // 効果音より聞き取りやすいよう、全体の音量(master)を通さずに鳴らす
    source.connect(a.ctx.destination);
    source.start();
    currentVoice = source;
  });
}
