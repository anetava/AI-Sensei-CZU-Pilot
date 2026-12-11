import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const czech = JSON.parse(await readFile(join(publicDir, 'locales/cs.json'), 'utf8'));
const getLabel = key => key.split('.').reduce((entry, part) => entry?.[part], czech);

async function sourceFiles(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'vendor') files.push(...await sourceFiles(path));
    else if (entry.isFile() && /\.m?js$/.test(entry.name)) files.push(path);
  }
  return files;
}

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, child => walk(child, visit));
}

async function parse(path) {
  return ts.createSourceFile(path, await readFile(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
}

test('every literal translation key in the original app has a Czech string', async () => {
  const missing = new Set();
  for (const path of await sourceFiles(join(publicDir, 'js'))) {
    const tree = await parse(path);
    const bindings = new Map();
    function check(expr) {
      if (ts.isStringLiteralLike(expr)) {
        if (typeof getLabel(expr.text) !== 'string' || !getLabel(expr.text).trim()) {
          missing.add(relative(publicDir, path) + ' — ' + expr.text);
        }
      } else if (ts.isConditionalExpression(expr)) {
        check(expr.whenTrue);
        check(expr.whenFalse);
      } else if (ts.isIdentifier(expr) && bindings.has(expr.text)) {
        const value = bindings.get(expr.text);
        if (ts.isStringLiteralLike(value) || ts.isConditionalExpression(value)) check(value);
      }
    }
    walk(tree, node => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        bindings.set(node.name.text, node.initializer);
      }
      if (!ts.isCallExpression(node) || !node.arguments.length) return;
      const name = ts.isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression;
      if (ts.isIdentifier(name) && name.text === 't') check(node.arguments[0]);
    });
  }
  assert.deepEqual([...missing].sort(), []);
});

test('practice criteria, ratings, timeline activities and observation prompts have Czech labels', async () => {
  const keys = new Set();
  const constants = await parse(join(publicDir, 'js/shared-constants.js'));
  walk(constants, node => {
    if (!ts.isVariableDeclaration(node)) return;
    if (node.name.getText() === 'TIMELINE_EVENT_TYPES') {
      for (const event of node.initializer.properties) keys.add('observation.btn.' + event.initializer.text);
    }
    if (node.name.getText() === 'OBSERVATION_QUESTIONS') {
      for (const question of node.initializer.elements) keys.add('observation.questions.' + question.text);
    }
  });
  const practice = await parse(join(publicDir, 'js/views/professor/pedagogical-practice/microteaching-view.js'));
  walk(practice, node => {
    if (ts.isBinaryExpression(node) && node.left.getText() === 'this.sections' && ts.isArrayLiteralExpression(node.right)) {
      for (const section of node.right.elements) {
        for (const field of section.properties) {
          if (field.name.text === 'id') keys.add('microteaching.sections.' + field.initializer.text);
          if (field.name.text === 'criteria') {
            for (const item of field.initializer.elements) keys.add('microteaching.criteria.' + item.text);
          }
        }
      }
    }
    if (ts.isCallExpression(node) && node.expression.getText() === 'this._renderSegmentOption') {
      keys.add('microteaching.status.' + node.arguments[1].text);
    }
  });
  for (const group of ['observation.btn', 'observation.questions', 'microteaching.sections', 'microteaching.criteria', 'microteaching.status']) {
    assert.ok([...keys].some(key => key.startsWith(group + '.')), group);
  }
  assert.deepEqual([...keys].filter(key => !getLabel(key)), []);
});

test('the English catalog covers Czech labels and preserves every named interpolation', async () => {
  const english = JSON.parse(await readFile(join(publicDir, 'locales/en.json'), 'utf8'));
  const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort();
  function compare(source, target, prefix='') {
    for (const [key, value] of Object.entries(source)) {
      const path = prefix + key;
      if (typeof value !== 'string') { compare(value, target?.[key], path + '.'); continue; }
      assert.equal(typeof target?.[key], 'string', path);
      assert.ok(target[key].trim(), path);
      assert.deepEqual(placeholders(target[key]), placeholders(value), path);
    }
  }
  compare(czech, english);
});
