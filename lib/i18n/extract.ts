import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

/**
 * ソースコードから、翻訳する日本語の文を集める(テストと scripts/i18n.mjs で使う)。
 * - 文字列に日本語が入っていれば、その文字列を辞書の鍵にする(画面に出す前に t() を通す)
 * - JSX に直接書いた日本語と、${} を含むテンプレート文字列の日本語は、鍵にできないので問題として返す
 */
const JA = /[\u3040-\u30ff\u4e00-\u9fff]/;

/** 日本語のままでよいファイル(検索エンジン向けのページ情報、サーバーだけで使う設定など) */
export const JA_ONLY: RegExp[] = [
  /^app\/.*layout\.tsx$/,
  /^app\/manifest\.ts$/,
  /^app\/.*opengraph-image\.tsx$/,
  /^lib\/site\.ts$/,
  /^app\/about\/page\.tsx$/,
  /^lib\/i18n\//,
  /\.test\.tsx?$/,
  /^lib\/testWords\.ts$/,
];

export type Problem = { file: string; line: number; text: string; kind: "jsx" | "template" };

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.tsx?$/.test(name)) out.push(path);
  }
}

export function sourceFiles(root: string): string[] {
  const files: string[] = [];
  for (const dir of ["app", "components", "lib", "stores"]) walk(join(root, dir), files);
  return files.map((f) => relative(root, f)).filter((f) => !JA_ONLY.some((re) => re.test(f)));
}

export function extract(root: string): { keys: Map<string, string>; problems: Problem[] } {
  const keys = new Map<string, string>();
  const problems: Problem[] = [];
  for (const file of sourceFiles(root)) {
    const text = readFileSync(join(root, file), "utf8");
    if (!JA.test(text)) continue;
    const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const lines = text.split("\n");
    // 「i18n-ignore」と書いた行と、その次の行の文字列は訳さない(名前の材料など)
    const ignored = (n: ts.Node) => {
      const line = src.getLineAndCharacterOfPosition(n.getStart()).line;
      return lines[line].includes("i18n-ignore") || (line > 0 && lines[line - 1].includes("i18n-ignore"));
    };
    const where = (n: ts.Node) => `${file}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
    const visit = (node: ts.Node) => {
      // "…" + "…" のように文字列だけをつないだものは、つないだ全体を1つの鍵にする(お知らせの本文など)
      const joined = concatenated(node);
      if (joined !== null) {
        if (JA.test(joined) && !ignored(node) && !keys.has(joined)) keys.set(joined, where(node));
        return;
      }
      if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && JA.test(node.text)) {
        if (!ignored(node) && !keys.has(node.text)) keys.set(node.text, where(node));
      } else if (ts.isTemplateExpression(node) && JA.test(node.getText())) {
        problems.push({ file, line: src.getLineAndCharacterOfPosition(node.getStart()).line + 1, text: node.getText(), kind: "template" });
      } else if (ts.isJsxText(node) && JA.test(node.text)) {
        problems.push({ file, line: src.getLineAndCharacterOfPosition(node.getStart()).line + 1, text: node.text.trim(), kind: "jsx" });
      }
      // import の文字列や型の文字列は鍵にしない
      if (ts.isImportDeclaration(node) || ts.isLiteralTypeNode(node)) return;
      ts.forEachChild(node, visit);
    };
    visit(src);
  }
  return { keys, problems };
}

/** 文字列リテラルだけを + でつないだ式なら、つないだ文字列(それ以外は null) */
function concatenated(node: ts.Node): string | null {
  if (!ts.isBinaryExpression(node) || node.operatorToken.kind !== ts.SyntaxKind.PlusToken) return null;
  const part = (n: ts.Node): string | null =>
    ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ? n.text : ts.isParenthesizedExpression(n) ? part(n.expression) : concatenated(n);
  const left = part(node.left);
  const right = part(node.right);
  return left === null || right === null ? null : left + right;
}

/** {name} の一覧(訳でも同じものを使っているか確かめる) */
export const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
