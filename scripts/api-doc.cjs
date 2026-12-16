#!/usr/bin/env node
/*
 * Generates the method tables in docs/SEMANTIC_API.md from the backend SDK's
 * own code: every namespace on IBackendSDK, every public method of its
 * class, and the first sentence of each method's doc comment.
 *
 *   node scripts/api-doc.cjs           rewrite the tables in the doc
 *   node scripts/api-doc.cjs --check   exit 1 if the doc is out of date
 *
 * packages/backend/src/__tests__/api-doc.test.ts runs the check.
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'packages/backend/src');
const DOC = path.join(ROOT, 'docs/SEMANTIC_API.md');
const SDK_FILE = path.join(SRC, 'core/backend-sdk.ts');

function parse(file) {
  return ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
}

function walkFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' || e.name === '__mocks__' ? [] : walkFiles(p);
    return p.endsWith('.ts') && !p.endsWith('.d.ts') ? [p] : [];
  });
}

function summary(node) {
  const docs = node.jsDoc;
  if (!docs || docs.length === 0) return '';
  const last = docs[docs.length - 1];
  const raw = ts.getTextOfJSDocComment(last.comment) || '';
  const lines = raw.split('\n').map((l) => l.trim());
  const kept = [];
  for (const [i, line] of lines.entries()) {
    if (!line) break;
    kept.push(line);
    const next = lines[i + 1] || '';
    const openTick = (kept.join(' ').match(/`/g) || []).length % 2 === 1;
    if (!openTick && (/[.!?:]$/.test(line) || !/^[a-z`(]/.test(next))) break;
  }
  const paragraph = kept.join(' ').replace(/\s+/g, ' ');
  const sentence = paragraph.match(/^.*?[.!?](?=\s|$)/);
  let text = (sentence ? sentence[0] : paragraph).replace(/:$/, '.');
  const dep = (last.tags || []).find((t) => t.tagName.text === 'deprecated');
  if (dep) {
    const why = (ts.getTextOfJSDocComment(dep.comment) || '').replace(/\s+/g, ' ').trim();
    text = why ? `Deprecated: ${why.replace(/[.:]$/, '')}.` : `Deprecated. ${text}`;
  }
  if (text.length > 170) text = text.slice(0, 167).replace(/\s+\S*$/, '') + ' …';
  return text.replace(/\|/g, '\\|');
}

function signature(node, sf) {
  const name = node.name.getText(sf);
  const params = node.parameters.map((p) => {
    const n = p.name.kind === ts.SyntaxKind.Identifier ? p.name.getText(sf) : 'options';
    return (p.dotDotDotToken ? '...' : '') + n + (p.questionToken || p.initializer ? '?' : '');
  });
  return `${name}(${params.join(', ')})`;
}

function isPublic(member) {
  const mods = ts.getCombinedModifierFlags(member);
  if (mods & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) return false;
  const name = member.name && member.name.getText();
  return !!name && !name.startsWith('_') && !name.startsWith('#');
}

function methodsOf(members, sf, fallbacks = []) {
  const seen = new Map();
  for (const m of members) {
    const isMethod = ts.isMethodDeclaration(m) || ts.isMethodSignature(m);
    if (!isMethod || !isPublic(m)) continue;
    const name = m.name.getText(sf);
    const row = { name, signature: signature(m, sf), summary: summary(m) };
    const prev = seen.get(name);
    if (!prev || (!prev.summary && row.summary)) seen.set(name, row);
  }
  for (const row of seen.values()) {
    if (row.summary) continue;
    for (const fb of fallbacks) {
      const doc = fb.find((r) => r.name === row.name && r.summary);
      if (doc) { row.summary = doc.summary; break; }
    }
  }
  return [...seen.values()];
}

function collect() {
  const sdk = parse(SDK_FILE);
  let iface;
  ts.forEachChild(sdk, (n) => {
    if (ts.isInterfaceDeclaration(n) && n.name.text === 'IBackendSDK') iface = n;
  });
  if (!iface) throw new Error('IBackendSDK not found in packages/backend/src/core/backend-sdk.ts');

  const typeOf = new Map();
  for (const m of iface.members) {
    if (ts.isPropertySignature(m) && m.type && ts.isTypeReferenceNode(m.type)) {
      typeOf.set(m.name.getText(sdk), m.type.typeName.getText(sdk));
    }
  }

  const declarations = new Map();
  const implementers = new Map();
  for (const file of walkFiles(SRC)) {
    const sf = parse(file);
    ts.forEachChild(sf, (n) => {
      if ((ts.isClassDeclaration(n) || ts.isInterfaceDeclaration(n)) && n.name) {
        declarations.set(n.name.text, { node: n, sf });
      }
      if (ts.isClassDeclaration(n) && n.heritageClauses) {
        for (const h of n.heritageClauses) {
          for (const t of h.types) {
            const name = t.expression.getText(sf);
            if (!implementers.has(name)) implementers.set(name, []);
            implementers.get(name).push(methodsOf(n.members, sf));
          }
        }
      }
    });
  }

  const tables = new Map();
  tables.set('core', methodsOf(iface.members, sdk, implementers.get('IBackendSDK') || []));
  for (const [namespace, typeName] of typeOf) {
    if (namespace === 'portal') continue;
    const decl = declarations.get(typeName);
    if (!decl) throw new Error(`No class or interface ${typeName} (sdk.${namespace}) in packages/backend/src`);
    tables.set(namespace, methodsOf(decl.node.members, decl.sf, implementers.get(typeName) || []));
  }
  return tables;
}

function table(rows) {
  const lines = ['| Method | What it does |', '|---|---|'];
  for (const r of [...rows].sort((a, b) => a.name.localeCompare(b.name))) {
    lines.push(`| \`${r.signature}\` | ${r.summary || '(no description)'} |`);
  }
  return lines.join('\n');
}

function render(doc, tables = collect()) {
  const found = new Set();
  const out = doc.replace(
    /<!-- api:([A-Za-z]+) -->\n[\s\S]*?<!-- \/api:\1 -->/g,
    (_, ns) => {
      if (!tables.has(ns)) throw new Error(`docs/SEMANTIC_API.md has a table for sdk.${ns}, which IBackendSDK doesn't have`);
      found.add(ns);
      return `<!-- api:${ns} -->\n${table(tables.get(ns))}\n<!-- /api:${ns} -->`;
    }
  );
  const missing = [...tables.keys()].filter((ns) => !found.has(ns));
  if (missing.length) {
    throw new Error(`docs/SEMANTIC_API.md has no table for: ${missing.join(', ')} (add <!-- api:NAME --><!-- /api:NAME --> where it belongs)`);
  }
  return out;
}

module.exports = { collect, render, DOC };

if (require.main === module) {
  const doc = fs.readFileSync(DOC, 'utf8');
  const next = render(doc);
  if (process.argv.includes('--check')) {
    if (next !== doc) {
      console.error('docs/SEMANTIC_API.md is out of date: run `yarn docs:api`');
      process.exit(1);
    }
    console.log('docs/SEMANTIC_API.md is up to date');
  } else {
    fs.writeFileSync(DOC, next);
    console.log('docs/SEMANTIC_API.md: tables regenerated');
  }
}
