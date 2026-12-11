'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import { CASES } from '../benchmark/cases.js';
import { RULES } from '../src/rules.js';
import { evaluate, METRIC_GROUPS, EXCLUDED_GROUPS } from '../benchmark/metrics.js';

const RULE_IDS = new Set(RULES.map(function (r) { return r.id; }));

test('标注集用例 id 唯一', function () {
  const ids = CASES.map(function (c) { return c.id; });
  assert.equal(new Set(ids).size, ids.length);
});

test('标注集引用的规则 id 都存在', function () {
  for (const c of CASES) {
    for (const e of c.expected) {
      const id = typeof e === 'string' ? e : e.rule;
      assert.ok(RULE_IDS.has(id), c.id + ' 引用了不存在的规则 ' + id);
    }
  }
});

test('标注集分组合法', function () {
  const allowed = METRIC_GROUPS.concat(['blind']).concat(EXCLUDED_GROUPS);
  for (const c of CASES) {
    assert.ok(allowed.indexOf(c.group) >= 0, c.id + ' 分组非法: ' + c.group);
  }
});

test('每个用例的 code 与 expected 都是数组/字符串', function () {
  for (const c of CASES) {
    assert.equal(typeof c.code, 'string');
    assert.ok(Array.isArray(c.expected));
    assert.ok(c.code.length > 0);
  }
});

test('evaluate() 输出指标落在 [0,1]', function () {
  const r = evaluate();
  for (const m of [r.main, r.ideal, r.blind]) {
    for (const k of ['precision', 'recall', 'f1', 'f2', 'localization']) {
      if (m[k] === null) continue;
      assert.ok(m[k] >= 0 && m[k] <= 1, k + ' 越界: ' + m[k]);
    }
  }
  assert.ok(r.main.cases > 0);
  assert.equal(r.total, CASES.length);
});

test('不可判定与争议用例不计入主指标', function () {
  const r = evaluate();
  const inMain = r.cases.filter(function (c) { return METRIC_GROUPS.indexOf(c.group) >= 0; });
  assert.equal(r.main.cases, inMain.length);
  for (const c of r.cases) {
    if (EXCLUDED_GROUPS.indexOf(c.group) < 0) continue;
    assert.ok(inMain.indexOf(c) < 0);
  }
});
