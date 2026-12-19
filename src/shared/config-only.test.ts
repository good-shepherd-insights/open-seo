import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import * as billing from "./billing";

// Billing ids and dollar amounts live in src/shared/billing.ts only: anywhere
// else they drift from what billing charges. Comments may name them.
const CONFIG = "src/shared/billing.ts";
const ROOT = join(import.meta.dirname, "../..");
const BILLING_IDS = new Set(
  Object.entries(billing)
    .filter(
      ([name, value]) =>
        /^AUTUMN_\w+_ID$/.test(name) && typeof value === "string",
    )
    .map(([, value]) => value),
);
const DOLLARS = /\$\d/;

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });

// "$1" as a String.replace() replacement names a capture group, not dollars.
const isReplacement = (part: ts.Node) => {
  const node = ts.isTemplateHead(part)
    ? part.parent
    : ts.isTemplateMiddle(part) || ts.isTemplateTail(part)
      ? part.parent.parent
      : part;
  return (
    ts.isCallExpression(node.parent) &&
    node.parent.arguments[1] === node &&
    ts.isPropertyAccessExpression(node.parent.expression) &&
    /^replace(All)?$/.test(node.parent.expression.name.text)
  );
};

function literals(file: string) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const found: { text: string; line: number }[] = [];
  const visit = (node: ts.Node) => {
    if (
      (ts.isStringLiteralLike(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node) ||
        ts.isJsxText(node)) &&
      !isReplacement(node)
    )
      found.push({
        text: node.text,
        line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
      });
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe("config only", () => {
  it("keeps billing ids and dollar amounts in src/shared/billing.ts", () => {
    const offenders = sources(join(ROOT, "src"))
      .map((file) => relative(ROOT, file))
      .filter((file) => file !== CONFIG)
      .flatMap((file) =>
        literals(join(ROOT, file))
          .filter(({ text }) => BILLING_IDS.has(text) || DOLLARS.test(text))
          .map(({ text, line }) => `${file}:${line} ${JSON.stringify(text)}`),
      );
    expect(offenders).toEqual([]);
  }, 60_000);
});
