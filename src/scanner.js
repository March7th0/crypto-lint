'use strict';

import fs from 'node:fs';
import path from 'node:path';
import { tokenize } from './tokenizer.js';
import { RULES, SEVERITY_ORDER } from './rules.js';

const EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.html', '.htm', '.vue', '.svelte']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.cache', 'out', 'vendor']);

export function snippetAt(src, token) {
  const lines = src.split('\n');
  const line = lines[token.line - 1] || '';
  return line.trim().slice(0, 160);
}

// 抽取 HTML / Vue / Svelte 内联脚本
export function extractScriptBlocks(src) {
  const blocks = [];
  const re = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let m = re.exec(src);
  while (m !== null) {
    const lineOffset = src.slice(0, m.index).split('\n').length - 1;
    blocks.push({ code: m[1], lineOffset: lineOffset });
    m = re.exec(src);
  }
  return blocks;
}

export function lintSource(src, filename, lineOffset) {
  const offset = lineOffset || 0;
  const tokens = tokenize(src);
  const findings = [];
  for (const rule of RULES) {
    const ctx = {
      tokens: tokens,
      src: src,
      filename: filename,
      rule: rule,
      report: function (r, token, message) {
        findings.push({
          file: filename,
          line: token.line + offset,
          col: token.col,
          rule: r.id,
          severity: r.severity,
          title: r.title,
          message: message || r.detail,
          fix: r.fix,
          snippet: snippetAt(src, token)
        });
      }
    };
    try {
      rule.scan(ctx);
    } catch (err) {
      // 单条规则异常不影响其余规则
    }
  }
  findings.sort(function (a, b) {
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    if (a.line !== b.line) return a.line - b.line;
    return a.col - b.col;
  });
  return findings;
}

export function lintFile(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.html' || ext === '.htm' || ext === '.vue' || ext === '.svelte') {
    const findings = [];
    for (const block of extractScriptBlocks(src)) {
      for (const f of lintSource(block.code, filePath, block.lineOffset)) findings.push(f);
    }
    return findings;
  }
  return lintSource(src, filePath, 0);
}

export function scanPaths(paths, options) {
  const opts = options || {};
  const files = [];
  const findings = [];
  const minSeverity = opts.minSeverity ? (SEVERITY_ORDER[opts.minSeverity] || 2) : 0;

  const walk = function (target) {
    let st;
    try {
      st = fs.statSync(target);
    } catch (err) {
      return;
    }
    if (st.isDirectory()) {
      let entries = [];
      try {
        entries = fs.readdirSync(target);
      } catch (err) {
        return;
      }
      for (const entry of entries) {
        if (SKIP_DIRS.has(entry)) continue;
        if (entry.charAt(0) === '.' && entry !== '.github') continue;
        walk(path.join(target, entry));
      }
      return;
    }
    if (!st.isFile()) return;
    const ext = path.extname(target).toLowerCase();
    if (!EXTENSIONS.has(ext)) return;
    if (target.indexOf('node_modules' + path.sep) >= 0) return;
    files.push(target);
    try {
      for (const f of lintFile(target)) {
        if (opts.rule && f.rule !== opts.rule) continue;
        if ((SEVERITY_ORDER[f.severity] || 0) < minSeverity) continue;
        findings.push(f);
      }
    } catch (err) {
      // 单文件解析失败不影响整体扫描
    }
  };

  for (const p of paths) walk(p);
  return { files: files, findings: findings };
}
