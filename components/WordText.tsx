import { furigana } from "@/lib/furigana";
import type { WordSense } from "@/lib/types";

/**
 * 単語のつづり。日本語は漢字にふりがなを付ける(ふりがなは常に出す)。
 * ruby に対応しないブラウザでは「予約(よやく)する」のように、かっこ書きで出る
 */
export function WordText({ sense, className }: { sense: Pick<WordSense, "word" | "lang" | "ipa">; className?: string }) {
  if (sense.lang !== "ja") return className ? <span className={className}>{sense.word}</span> : <>{sense.word}</>;
  const parts = furigana(sense.word, sense.ipa);
  if (parts.every((p) => !p.ruby)) return <span className={className}>{sense.word}</span>;
  return (
    <span lang="ja" className={className} data-testid="word-ruby">
      {parts.map((p, i) =>
        p.ruby ? (
          <ruby key={i}>
            {p.text}
            <rp>(</rp>
            <rt className="text-[0.45em] font-bold tracking-normal">{p.ruby}</rt>
            <rp>)</rp>
          </ruby>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </span>
  );
}
