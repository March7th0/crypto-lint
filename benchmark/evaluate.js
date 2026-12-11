#!/usr/bin/env node
'use strict';

// 跑一遍标注集，写出 benchmark/results.json 与 benchmark/results.md，并打印摘要。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate } from './metrics.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const result = evaluate();

function pct(v) {
  return v === null || v === undefined ? '-' : (v * 100).toFixed(1) + '%';
}

function num(v) {
  return v === null || v === undefined ? '-' : v.toFixed(4);
}

function metricRow(name, m) {
  return '| ' + name + ' | ' + m.cases + ' | ' + m.tp + ' | ' + m.fp + ' | ' + m.fn + ' | ' +
    pct(m.precision) + ' | ' + pct(m.recall) + ' | ' + num(m.f1) + ' | ' + num(m.f2) + ' | ' + pct(m.localization) + ' |';
}

const lines = [];
lines.push('# crypto-lint 标注评测结果');
lines.push('');
lines.push('由 `node benchmark/evaluate.js` 生成，标注集见 `benchmark/cases.js`，匹配口径见 `benchmark/metrics.js`。');
lines.push('');
lines.push('## 1. 用例构成');
lines.push('');
lines.push('| 分组 | 用例数 | 是否计入主指标 |');
lines.push('| --- | --- | --- |');
const groupDesc = {
  positive: '工具声明覆盖范围内的真实误用',
  negative: '安全写法，期望零报告',
  blind: '真实误用，但落在词法级工具的设计盲区',
  undecidable: '安全性取决于运行期取值',
  disputed: '规则触发与安全判断存在分歧'
};
const groupScope = { positive: '是', negative: '是', blind: '否（单列，并入理想口径）', undecidable: '否', disputed: '否' };
for (const g of Object.keys(groupDesc)) {
  lines.push('| ' + g + '（' + groupDesc[g] + '） | ' + (result.groups[g] || 0) + ' | ' + groupScope[g] + ' |');
}
lines.push('');
lines.push('## 2. 规则级指标');
lines.push('');
lines.push('| 口径 | 用例数 | TP | FP | FN | 精确率 | 召回率 | F1 | F2 | 定位一致率 |');
lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
lines.push(metricRow('主指标（positive + negative）', result.main));
lines.push(metricRow('理想口径（主指标 + blind）', result.ideal));
lines.push(metricRow('盲区组（blind）', result.blind));
lines.push('');
lines.push('- TP 含「严格命中」与「仅规则命中」；定位一致率 = 严格命中 / TP。');
lines.push('- F2 按召回率加权（β=2），对应「尽量多报真实问题、同时控制误报」的取舍。');
lines.push('');
lines.push('## 3. 用例级指标');
lines.push('');
lines.push('| 口径 | 应报用例 | 检出 | 检出率 | 应零报用例 | 零报 | 干净率 |');
lines.push('| --- | --- | --- | --- | --- | --- | --- |');
const caseRow = function (name, c) {
  return '| ' + name + ' | ' + c.shouldReport + ' | ' + c.detected + ' | ' + pct(c.detectionRate) + ' | ' +
    c.shouldBeClean + ' | ' + c.clean + ' | ' + pct(c.cleanRate) + ' |';
};
lines.push(caseRow('主指标', result.mainCaseLevel));
lines.push(caseRow('理想口径', result.idealCaseLevel));
lines.push(caseRow('盲区组', result.blindCaseLevel));
lines.push('');
lines.push('## 4. 逐规则指标（主指标口径）');
lines.push('');
lines.push('| 规则 | TP | FP | FN | 精确率 | 召回率 | F2 |');
lines.push('| --- | --- | --- | --- | --- | --- | --- |');
for (const id of Object.keys(result.perRuleMain)) {
  const s = result.perRuleMain[id];
  if (s.tp + s.fp + s.fn === 0) continue;
  lines.push('| ' + id + ' | ' + s.tp + ' | ' + s.fp + ' | ' + s.fn + ' | ' + pct(s.precision) + ' | ' + pct(s.recall) + ' | ' + num(s.f2) + ' |');
}
lines.push('');
lines.push('## 5. 差异清单');
lines.push('');
const diffs = result.cases.filter(function (c) {
  return (c.fp.length || c.fn.length || c.tpLoose.length) && c.group !== 'undecidable' && c.group !== 'disputed';
});
if (!diffs.length) {
  lines.push('无差异。');
}
for (const c of diffs) {
  lines.push('### ' + c.id + '（' + c.group + '）');
  lines.push('');
  lines.push('- 标注：' + (c.expected.length ? c.expected.map(function (e) { return e.rule + (e.line === null ? '' : '@' + e.line); }).join('、') : '零报告'));
  lines.push('- 实际：' + (c.actual.length ? c.actual.map(function (a) { return a.rule + '@' + a.line; }).join('、') : '零报告'));
  if (c.fn.length) lines.push('- 漏报：' + c.fn.map(function (x) { return x.rule + (x.line === null ? '' : '@' + x.line); }).join('、'));
  if (c.fp.length) lines.push('- 多报：' + c.fp.map(function (x) { return x.rule + '@' + x.line; }).join('、'));
  if (c.tpLoose.length) lines.push('- 定位偏差：' + c.tpLoose.map(function (x) { return x.rule + ' 标注@' + x.line + ' 实际@' + x.actualLine; }).join('、'));
  lines.push('- 说明：' + c.why);
  lines.push('');
  lines.push('```js');
  lines.push(c.code);
  lines.push('```');
  lines.push('');
}
lines.push('## 6. 不计入指标的用例');
lines.push('');
for (const c of result.excluded) {
  lines.push('- ' + c.id + '（' + c.group + '）：' + c.why + '；工具实际报告：' +
    (c.actual.length ? c.actual.map(function (a) { return a.rule + '@' + a.line; }).join('、') : '零报告'));
}
lines.push('');

fs.writeFileSync(path.join(here, 'results.json'), JSON.stringify(result, null, 2) + '\n', 'utf8');
fs.writeFileSync(path.join(here, 'results.md'), lines.join('\n') + '\n', 'utf8');

console.log(lines.join('\n'));
