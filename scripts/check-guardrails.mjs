// Fails the build when a project rule is broken. Run: node scripts/check-guardrails.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';

const root = process.cwd();
const problems = [];
const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        return statSync(full).isDirectory() ? walk(full) : [full];
      })
    : [];

const BANNED_ENGINE_IMPORT = /^(react|react-dom|maplibre-gl)(\/|$)|\/(ui|map|hooks|state)\//;
const BANNED_ENGINE_GLOBAL = new Set(['window', 'document', 'navigator', 'localStorage', 'fetch']);

for (const file of walk(join(root, 'src')).filter((f) => /\.tsx?$/.test(f))) {
  const rel = relative(root, file).split(sep).join('/');
  const isEngine = rel.startsWith('src/engine/');
  const isTest = /\.test\.tsx?$/.test(rel);
  const source = ts.createSourceFile(rel, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const report = (node, message) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    problems.push(`${rel}:${line + 1} ${message}`);
  };
  const visit = (node) => {
    if (node.kind === ts.SyntaxKind.AnyKeyword) report(node, 'explicit any');
    if (ts.isPropertyAccessExpression(node) && node.expression.getText(source) === 'console') {
      if (!['error', 'warn'].includes(node.name.text)) report(node, `console.${node.name.text}`);
    }
    if (isEngine && !isTest) {
      if (ts.isImportDeclaration(node) && BANNED_ENGINE_IMPORT.test(node.moduleSpecifier.text)) {
        report(node, `engine imports ${node.moduleSpecifier.text}`);
      }
      const isName = ts.isIdentifier(node) && BANNED_ENGINE_GLOBAL.has(node.text);
      const isMember = isName && ts.isPropertyAccessExpression(node.parent) && node.parent.name === node;
      const isKey = isName && (ts.isPropertyAssignment(node.parent) || ts.isPropertySignature(node.parent)) && node.parent.name === node;
      if (isName && !isMember && !isKey) report(node, `engine uses ${node.text}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const text = source.text;
  if (/overpass|router\.project-osrm|api\.mapbox|googleapis\.com\/maps/i.test(text)) {
    problems.push(`${rel} references a runtime routing or Overpass service`);
  }
  if (/@ts-ignore|@ts-nocheck/.test(text)) problems.push(`${rel} suppresses the type checker`);
  if (/new Date\(\s*\d{4}\s*,/.test(text)) problems.push(`${rel} builds a browser-local Date; use dubaiDate()`);
}

for (const file of walk(join(root, 'public', 'data'))) {
  const bytes = statSync(file).size;
  if (bytes > 1_500_000) problems.push(`${relative(root, file)} is ${bytes} bytes (limit 1500000)`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('guardrails: ok');
