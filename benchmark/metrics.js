'use strict';

// 标注评测的匹配与度量逻辑（纯函数，不写文件）。
//
// 匹配单位是「一处应当报告的问题」：expected 里的一条记录对应工具的一次报告。
//   严格命中：规则一致且行号一致（expected 未给行号时只要求规则一致）
//   仅规则命中：规则一致但行号不一致，记入定位偏差
//   未命中（FN）：expected 里有、工具没报
//   多余报告（FP）：工具报了、expected 里没有对应条目（含同一问题重复报告）

import { lintSource } from '../src/scanner.js';
import { RULES } from '../src/rules.js';
import { CASES } from './cases.js';

export const METRIC_GROUPS = ['positive', 'negative'];
export const BLIND_GROUP = 'blind';
export const EXCLUDED_GROUPS = ['undecidable', 'disputed'];

function normExpected(e) {
  if (typeof e === 'string') return { rule: e, line: null };
  return { rule: e.rule, line: typeof e.line === 'number' ? e.line : null };
}

export function matchCase(expectedList, findings) {
  const actual = findings.map(function (f) { return { rule: f.rule, line: f.line, used: false }; });
  const expected = (expectedList || []).map(normExpected);
  const tpStrict = [];
  const tpLoose = [];
  const fn = [];
  const pending = [];
  for (const exp of expected) {
    const hit = exp.line === null
      ? actual.find(function (a) { return !a.used && a.rule === exp.rule; })
      : actual.find(function (a) { return !a.used && a.rule === exp.rule && a.line === exp.line; });
    if (hit) {
      hit.used = true;
      tpStrict.push({ rule: exp.rule, line: exp.line });
    } else {
      pending.push(exp);
    }
  }
  for (const exp of pending) {
    const hit = actual.find(function (a) { return !a.used && a.rule === exp.rule; });
    if (hit) {
      hit.used = true;
      tpLoose.push({ rule: exp.rule, line: exp.line, actualLine: hit.line });
    } else {
      fn.push({ rule: exp.rule, line: exp.line });
    }
  }
  const fp = actual.filter(function (a) { return !a.used; })
    .map(function (a) { return { rule: a.rule, line: a.line }; });
  return { tpStrict: tpStrict, tpLoose: tpLoose, fn: fn, fp: fp };
}

export function fbeta(p, r, beta) {
  if (p === null || r === null || p + r === 0) return null;
  const b2 = beta * beta;
  return (1 + b2) * p * r / (b2 * p + r);
}

export function aggregate(rows) {
  let tpStrict = 0;
  let tpLoose = 0;
  let fp = 0;
  let fn = 0;
  for (const r of rows) {
    tpStrict += r.tpStrict.length;
    tpLoose += r.tpLoose.length;
    fp += r.fp.length;
    fn += r.fn.length;
  }
  const tp = tpStrict + tpLoose;
  const precision = tp + fp > 0 ? tp / (tp + fp) : null;
  const recall = tp + fn > 0 ? tp / (tp + fn) : null;
  return {
    cases: rows.length,
    tp: tp,
    tpStrict: tpStrict,
    tpLoose: tpLoose,
    fp: fp,
    fn: fn,
    precision: precision,
    recall: recall,
    f1: fbeta(precision, recall, 1),
    f2: fbeta(precision, recall, 2),
    localization: tp > 0 ? tpStrict / tp : null
  };
}

export function caseLevel(rows) {
  const shouldReport = rows.filter(function (r) { return r.expectedCount > 0; });
  const shouldBeClean = rows.filter(function (r) { return r.expectedCount === 0; });
  const detected = shouldReport.filter(function (r) { return r.tpStrict.length + r.tpLoose.length > 0; }).length;
  const clean = shouldBeClean.filter(function (r) { return r.fp.length === 0; }).length;
  return {
    shouldReport: shouldReport.length,
    detected: detected,
    detectionRate: shouldReport.length ? detected / shouldReport.length : null,
    shouldBeClean: shouldBeClean.length,
    clean: clean,
    cleanRate: shouldBeClean.length ? clean / shouldBeClean.length : null
  };
}

export function perRule(rows) {
  const out = {};
  for (const rule of RULES) out[rule.id] = { tp: 0, fp: 0, fn: 0 };
  const bump = function (rule, key) {
    if (!out[rule]) out[rule] = { tp: 0, fp: 0, fn: 0 };
    out[rule][key]++;
  };
  for (const r of rows) {
    for (const x of r.tpStrict) bump(x.rule, 'tp');
    for (const x of r.tpLoose) bump(x.rule, 'tp');
    for (const x of r.fp) bump(x.rule, 'fp');
    for (const x of r.fn) bump(x.rule, 'fn');
  }
  for (const id of Object.keys(out)) {
    const s = out[id];
    s.precision = s.tp + s.fp > 0 ? s.tp / (s.tp + s.fp) : null;
    s.recall = s.tp + s.fn > 0 ? s.tp / (s.tp + s.fn) : null;
    s.f2 = fbeta(s.precision, s.recall, 2);
  }
  return out;
}

export function evaluate() {
  const cases = CASES.map(function (c) {
    const findings = lintSource(c.code, c.id + '.js', 0);
    const m = matchCase(c.expected, findings);
    return {
      id: c.id,
      group: c.group,
      why: c.why,
      code: c.code,
      expected: c.expected.map(normExpected),
      expectedCount: c.expected.length,
      actual: findings.map(function (f) { return { rule: f.rule, line: f.line, col: f.col }; }),
      tpStrict: m.tpStrict,
      tpLoose: m.tpLoose,
      fn: m.fn,
      fp: m.fp
    };
  });
  const inScope = cases.filter(function (c) { return METRIC_GROUPS.indexOf(c.group) >= 0; });
  const blind = cases.filter(function (c) { return c.group === BLIND_GROUP; });
  const excluded = cases.filter(function (c) { return EXCLUDED_GROUPS.indexOf(c.group) >= 0; });
  const all = inScope.concat(blind);
  return {
    total: cases.length,
    groups: cases.reduce(function (acc, c) { acc[c.group] = (acc[c.group] || 0) + 1; return acc; }, {}),
    main: aggregate(inScope),
    mainCaseLevel: caseLevel(inScope),
    ideal: aggregate(all),
    idealCaseLevel: caseLevel(all),
    blind: aggregate(blind),
    blindCaseLevel: caseLevel(blind),
    perRuleMain: perRule(inScope),
    perRuleAll: perRule(all),
    cases: cases,
    excluded: excluded.map(function (c) {
      return { id: c.id, group: c.group, why: c.why, expected: c.expected, actual: c.actual };
    })
  };
}
