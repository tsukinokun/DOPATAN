/**
 * 画面のコード(app と components)の日本語を、機械的に t() で包む(一度きりの書き換え用)。
 *   npx tsx scripts/i18n-wrap.ts <file>...
 * - JSX に直接書いた日本語 → {t("…")}
 * - 関数の中の日本語の文字列 → t("…")
 * - ${} を含む日本語のテンプレート文字列 → t("…{name}…", { name })
 * モジュールの一番外の定数(表など)は、表示するところで包むので、ここでは書き換えずに知らせる。
 */
import { readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";

const JA = /[\u3040-\u30ff\u4e00-\u9fff]/;

type Edit = { start: number; end: number; text: string };

function insideFunction(node: ts.Node): boolean {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isFunctionLike(p)) return true;
  }
  return false;
}

function skipLiteral(node: ts.StringLiteral | ts.NoSubstitutionTemplateLiteral): boolean {
  const p = node.parent;
  if (ts.isCallExpression(p) && ts.isIdentifier(p.expression) && ["t", "tSaved"].includes(p.expression.text)) return true;
  if (ts.isPropertyAssignment(p) && p.name === node) return true;
  if (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(p.operatorToken.kind)) return true;
  if (ts.isCaseClause(p) || ts.isImportDeclaration(p) || ts.isLiteralTypeNode(p) || ts.isElementAccessExpression(p)) return true;
  return false;
}

function varName(expr: ts.Expression, used: Set<string>): string {
  let base = "v";
  let e: ts.Expression = expr;
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e)) e = e.expression;
  if (ts.isIdentifier(e)) base = e.text;
  else if (ts.isPropertyAccessExpression(e)) base = e.name.text;
  else if (ts.isCallExpression(e)) {
    const c = e.expression;
    if (ts.isIdentifier(c)) base = c.text;
    else if (ts.isPropertyAccessExpression(c)) base = ts.isIdentifier(c.expression) && c.name.text === "toLocaleString" ? c.expression.text : c.name.text;
    if (ts.isPropertyAccessExpression(c) && c.name.text === "toLocaleString" && ts.isPropertyAccessExpression(c.expression)) base = c.expression.name.text;
  }
  if (!/^[A-Za-z_]\w*$/.test(base)) base = "v";
  let name = base;
  for (let i = 2; used.has(name); i++) name = `${base}${i}`;
  used.add(name);
  return name;
}

function templateToT(node: ts.TemplateExpression, src: ts.SourceFile): string {
  const used = new Set<string>();
  let text = node.head.text;
  const vars: string[] = [];
  for (const span of node.templateSpans) {
    const exprText = span.expression.getText(src);
    let e: ts.Expression = span.expression;
    // 数の toLocaleString() は t() がするので外す
    let value = exprText;
    if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && e.expression.name.text === "toLocaleString" && e.arguments.length === 0) {
      value = e.expression.expression.getText(src);
      e = e.expression.expression;
    }
    const name = varName(e, used);
    text += `{${name}}` + span.literal.text;
    vars.push(name === value ? name : `${name}: ${value}`);
  }
  return `t(${JSON.stringify(text)}, { ${vars.join(", ")} })`;
}

function combinable(kids: ts.NodeArray<ts.JsxChild>, src: ts.SourceFile): boolean {
  let ja = false;
  let expr = false;
  for (const k of kids) {
    if (ts.isJsxText(k)) {
      if (JA.test(k.text)) ja = true;
    } else if (ts.isJsxExpression(k)) {
      if (!k.expression) continue;
      const text = k.expression.getText(src);
      // JSX や条件で出し分ける式、日本語を含む式はまとめない
      if (/[<?&|]/.test(text) || JA.test(text)) return false;
      expr = true;
    } else return false;
  }
  return ja && expr;
}

export function wrap(file: string): { changed: boolean; notes: string[] } {
  const original = readFileSync(file, "utf8");
  let text = original;
  const notes: string[] = [];
  for (let round = 0; round < 5; round++) {
    const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const edits: Edit[] = [];
    const line = (n: ts.Node) => src.getLineAndCharacterOfPosition(n.getStart(src)).line + 1;
    const visit = (node: ts.Node) => {
      // 文と {値} だけが並ぶ要素は、1つの文にまとめて訳す(語順が言語で変わるので)
      if ((ts.isJsxElement(node) || ts.isJsxFragment(node)) && combinable(node.children, src)) {
        const kids = node.children;
        const used = new Set<string>();
        let msg = "";
        const vars: string[] = [];
        for (const k of kids) {
          if (ts.isJsxText(k)) msg += k.text;
          else if (ts.isJsxExpression(k) && k.expression) {
            const value = k.expression.getText(src);
            const name = varName(k.expression, used);
            msg += `{${name}}`;
            vars.push(name === value ? name : `${name}: ${value}`);
          }
        }
        const first = kids[0].getFullStart();
        const last = kids[kids.length - 1].getEnd();
        const raw = src.text.slice(first, last);
        const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
        const core = msg.trim().replace(/\s*\n\s*/g, " ");
        edits.push({ start: first, end: last, text: `${m[1]}{t(${JSON.stringify(core)}, { ${vars.join(", ")} })}${m[3]}` });
        return;
      }
      if (ts.isJsxText(node) && JA.test(node.text)) {
        const raw = node.getFullText(src);
        const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
        const core = m[2].replace(/\s*\n\s*/g, " ");
        edits.push({ start: node.getFullStart(), end: node.getEnd(), text: `${m[1]}{t(${JSON.stringify(core)})}${m[3]}` });
        return;
      }
      if (ts.isTemplateExpression(node) && JA.test(node.getText(src))) {
        if (!insideFunction(node)) {
          notes.push(`${file}:${line(node)} モジュールの外側のテンプレート`);
          return;
        }
        edits.push({ start: node.getStart(src), end: node.getEnd(), text: templateToT(node, src) });
        return;
      }
      if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && JA.test(node.text) && !skipLiteral(node)) {
        if (!insideFunction(node)) {
          notes.push(`${file}:${line(node)} 表の文字列: ${node.text.slice(0, 40)}`);
          return;
        }
        const quoted = JSON.stringify(node.text);
        const inAttr = ts.isJsxAttribute(node.parent);
        edits.push({ start: node.getStart(src), end: node.getEnd(), text: inAttr ? `{t(${quoted})}` : `t(${quoted})` });
        return;
      }
      ts.forEachChild(node, visit);
    };
    visit(src);
    if (edits.length === 0) break;
    edits.sort((a, b) => b.start - a.start);
    for (const e of edits) text = text.slice(0, e.start) + e.text + text.slice(e.end);
    if (round === 0) notes.length = notes.length; // 1回目の知らせだけ残す
  }
  if (text !== original) {
    if (!/import \{[^}]*\bt\b[^}]*\} from "@\/lib\/i18n";/.test(text)) {
      // 最後の import のあとに足す
      const imports = [...text.matchAll(/^import [\s\S]*?from "[^"]+";\n/gm)];
      const last = imports[imports.length - 1];
      const at = last ? last.index! + last[0].length : 0;
      text = text.slice(0, at) + 'import { t } from "@/lib/i18n";\n' + text.slice(at);
    }
    writeFileSync(file, text);
  }
  return { changed: text !== original, notes: [...new Set(notes)] };
}

for (const file of process.argv.slice(2)) {
  const { changed, notes } = wrap(file);
  console.log(`${changed ? "changed" : "same   "} ${file}`);
  for (const n of notes) console.log("  " + n);
}
