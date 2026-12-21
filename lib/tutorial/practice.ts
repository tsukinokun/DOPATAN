import { pickDistractors } from "@/lib/distractors";
import { seededRng, shuffle } from "@/lib/random";
import type { Question } from "@/lib/session";
import type { QuestionMode, WordSense } from "@/lib/types";

/** 練習プレイの台本。問題は正解するまで先に進まない */
export type PracticeStep =
  | {
      kind: "talk";
      id: string;
      text: string;
      button: string;
      /** HUD のどこを光らせるか */
      highlight?: "timer" | "combo";
      /** フィーバーの演出を見せてから先に進める */
      fever?: boolean;
      /** 最後のステップ(紙吹雪) */
      finale?: boolean;
    }
  | {
      kind: "question";
      id: string;
      /** 600点帯のやさしい語 */
      senseId: string;
      mode: QuestionMode;
      choices: 1 | 2 | 4;
      text: string;
      /** タップで答える設定がオフのときの文 */
      textNoTap?: string;
    };

export const PRACTICE_STEPS: PracticeStep[] = [
  {
    kind: "talk",
    id: "welcome",
    text: "ようこそ! DOPATAN は、90秒で英単語をどんどん答えるゲームだよ。まずは時間なしで練習しよう!",
    button: "はじめる",
  },
  {
    kind: "question",
    id: "intro",
    senseId: "phone-1",
    mode: "wordToPicture",
    choices: 1,
    text: "「NEW!」は新しい単語。上の単語を指でつかんで、下の絵に重ねてね。",
  },
  {
    kind: "question",
    id: "tap",
    senseId: "desk-1",
    mode: "wordToPicture",
    choices: 2,
    text: "下の絵をタップしても答えられるよ。押したまま指をずらすとキャンセルできるよ。「desk」はどっち?",
    textNoTap: "上の単語を、合う絵に重ねよう。絵の外で離すとキャンセルできるよ。「desk」はどっち?",
  },
  {
    kind: "question",
    id: "four",
    senseId: "email-1",
    mode: "wordToPicture",
    choices: 4,
    text: "慣れてくると4択になるよ。迷ったら少し待つと💡ヒントでハズレが消えていくよ(点は減るよ。設定でオフにもできるよ)。",
  },
  {
    kind: "question",
    id: "picture",
    senseId: "team-1",
    mode: "pictureToWord",
    choices: 4,
    text: "反対に、絵を見て合う英単語を選ぶ問題もあるよ。",
  },
  {
    kind: "question",
    id: "listening",
    senseId: "book-2",
    mode: "listening",
    choices: 4,
    text: "🔊は音を聞いて選ぶ問題。🔊をタップすると、もう一度聞けるよ。",
  },
  {
    kind: "question",
    id: "spelling",
    senseId: "goal-1",
    mode: "spelling",
    choices: 1,
    text: "つづり並べ替え。文字を順番にタップして、英単語を作ろう。間違えたら ⌫ で戻せるよ。",
  },
  {
    kind: "talk",
    id: "combo",
    highlight: "combo",
    fever: true,
    text: "続けて正解するとコンボ! 点数がどんどん上がるよ。10コンボでフィーバー、スコアが3倍になるよ。",
    button: "フィーバーを見る",
  },
  {
    kind: "talk",
    id: "timer",
    highlight: "timer",
    text: "本番は90秒。左上の ✕ で一時停止できるよ。覚えた単語は、忘れかけたころにまた出てくるよ。",
    button: "つぎへ",
  },
  {
    kind: "talk",
    id: "after",
    text: "遊び終わると、コインと経験値がもらえるよ。プレイヤーレベル × 1% のスコアボーナスもつく! コインでガチャを回して、スキンを集めよう。",
    button: "つぎへ",
  },
  {
    kind: "talk",
    id: "done",
    finale: true,
    text: "練習おわり! さっそく本番に挑戦しよう!",
    button: "本番スタート ▶",
  },
];

/** 台本の問題を作る(選択肢の並びは毎回同じ) */
export function practiceQuestion(
  step: Extract<PracticeStep, { kind: "question" }>,
  words: readonly WordSense[],
  key: number,
): Question | null {
  const target = words.find((w) => w.id === step.senseId);
  if (!target) return null;
  const rng = seededRng(7 + key);
  const pool = words.filter((w) => w.band === target.band);
  const options = step.choices === 1 ? [target] : shuffle([target, ...pickDistractors(target, pool, step.choices - 1, rng)], rng);
  return { step: key, target, options, mode: step.mode, isIntro: step.mode !== "spelling" && step.choices === 1, comeback: false };
}
