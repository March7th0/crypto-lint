#!/usr/bin/env node
'use strict';

import { scanPaths } from './scanner.js';
import { SEVERITY_ORDER, SEVERITY_NAMES } from './rules.js';

const VERSION = '0.1.0';

function parseArgs(argv) {
  const opts = { paths: [], json: false, minLevel: 'medium', rule: null, exitCode: true, help: false };
  for (const arg of argv) {
    if (arg === '--json') opts.json = true;
    else if (arg === '--no-exit-code') opts.exitCode = false;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg.indexOf('--min-level=') === 0) opts.minLevel = arg.slice('--min-level='.length);
    else if (arg.indexOf('--rule=') === 0) opts.rule = arg.slice('--rule='.length);
    else opts.paths.push(arg);
  }
  if (opts.paths.length === 0) opts.paths = ['.'];
  return opts;
}

function helpText() {
  return [
    'crypto-lint ' + VERSION + ' · 零依赖的密码学误用静态检查器',
    '',
    '用法:',
    '  node src/cli.js [路径...] [选项]',
    '',
    '选项:',
    '  --json            以 JSON 输出',
    '  --min-level=lv    最低报告级别 low|medium|high|critical（默认 medium）',
    '  --rule=id         只报告指定规则',
    '  --no-exit-code    始终以 0 退出',
    '  -h, --help        显示帮助',
    '',
    '退出码: 存在达到最低级别的问题时为 1，否则为 0。'
  ].join('\n');
}

function formatText(result) {
  const lines = [];
  lines.push('crypto-lint ' + VERSION + ' · 扫描 ' + result.files.length + ' 个文件');
  const counts = {};
  for (const f of result.findings) counts[f.severity] = (counts[f.severity] || 0) + 1;
  let lastFile = null;
  for (const f of result.findings) {
    if (f.file !== lastFile) {
      lines.push('');
      lines.push(f.file);
      lastFile = f.file;
    }
    lines.push('  ' + f.line + ':' + f.col + '  ' + f.severity + '  ' + f.rule + '  ' + f.message);
    if (f.snippet) lines.push('      ' + f.snippet);
    lines.push('      → ' + f.fix);
  }
  lines.push('');
  const summary = SEVERITY_NAMES.map(function (s) { return s + ' ' + (counts[s] || 0); }).join(' / ');
  lines.push('共 ' + result.findings.length + ' 处问题（' + summary + '）');
  return lines.join('\n');
}

const opts = parseArgs(process.argv.slice(2));

if (opts.help) {
  console.log(helpText());
  process.exit(0);
}

const result = scanPaths(opts.paths, { minSeverity: opts.minLevel, rule: opts.rule });

if (opts.json) {
  console.log(JSON.stringify({ version: VERSION, scanned: result.files.length, findings: result.findings }, null, 2));
} else {
  console.log(formatText(result));
}

if (opts.exitCode) {
  const threshold = SEVERITY_ORDER[opts.minLevel] || 2;
  const hit = result.findings.some(function (f) { return (SEVERITY_ORDER[f.severity] || 0) >= threshold; });
  process.exit(hit ? 1 : 0);
}
