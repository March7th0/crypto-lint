'use strict';

// 轻量词法分析器：零依赖，只为静态规则匹配服务。
// 设计取舍：不构建完整 AST，不解析正则/模板字面量内部表达式，
// 因此规则基于 token 序列与局部上下文做模式匹配，存在已知漏报（见 README）。

const BACKTICK = String.fromCharCode(96);
const DOLLAR_BRACE = '$' + '{';

function isIdStart(c) {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || c === '$';
}

function isIdPart(c) {
  return isIdStart(c) || (c >= '0' && c <= '9');
}

function isDigit(c) {
  return c >= '0' && c <= '9';
}

function isSpace(c) {
  return c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === '\f' || c === '\v';
}

// 前一个 token 能否结束一个表达式：决定 '/' 是除号还是正则字面量
function canEndExpr(t) {
  if (!t) return false;
  if (t.type === 'ident' || t.type === 'num' || t.type === 'str' || t.type === 'regex') return true;
  if (t.type === 'punct') return t.value === ')' || t.value === ']' || t.value === '}';
  return false;
}

export function tokenize(src) {
  const tokens = [];
  let i = 0;
  let line = 1;
  let col = 1;
  const n = src.length;
  let prev = null;

  function add(type, value, sl, sc) {
    const t = { type: type, value: value, line: sl, col: sc };
    tokens.push(t);
    prev = t;
    return t;
  }

  while (i < n) {
    const c = src.charAt(i);

    if (c === '\n') { line++; col = 1; i++; continue; }
    if (isSpace(c)) { i++; col++; continue; }

    if (c === '/' && src.charAt(i + 1) === '/') {
      while (i < n && src.charAt(i) !== '\n') { i++; col++; }
      continue;
    }

    if (c === '/' && src.charAt(i + 1) === '*') {
      i += 2; col += 2;
      while (i < n && !(src.charAt(i) === '*' && src.charAt(i + 1) === '/')) {
        if (src.charAt(i) === '\n') { line++; col = 1; } else col++;
        i++;
      }
      i += 2; col += 2;
      continue;
    }

    if (c === '"' || c === "'") {
      const quote = c;
      const sl = line; const sc = col;
      let value = '';
      i++; col++;
      while (i < n && src.charAt(i) !== quote) {
        const ch = src.charAt(i);
        if (ch === '\\') {
          value += ch;
          i++; col++;
          if (i < n) { value += src.charAt(i); i++; col++; }
          continue;
        }
        if (ch === '\n') { line++; col = 1; } else col++;
        value += ch;
        i++;
      }
      i++; col++;
      add('str', value, sl, sc);
      continue;
    }

    if (c === BACKTICK) {
      const sl = line; const sc = col;
      let value = '';
      let depth = 0;
      i++; col++;
      while (i < n) {
        const ch = src.charAt(i);
        if (ch === '\\') {
          value += ch;
          i++; col++;
          if (i < n) { value += src.charAt(i); i++; col++; }
          continue;
        }
        if (ch === '$' && src.charAt(i + 1) === '{') {
          depth++;
          value += DOLLAR_BRACE;
          i += 2; col += 2;
          continue;
        }
        if (ch === '}' && depth > 0) {
          depth--;
          value += '}';
          i++; col++;
          continue;
        }
        if (ch === BACKTICK && depth === 0) { i++; col++; break; }
        if (ch === '\n') { line++; col = 1; } else col++;
        value += ch;
        i++;
      }
      add('str', value, sl, sc);
      continue;
    }

    if (isDigit(c) || (c === '.' && isDigit(src.charAt(i + 1)))) {
      const sl = line; const sc = col;
      let value = '';
      while (i < n) {
        const ch = src.charAt(i);
        if (isIdPart(ch) || ch === '.') { value += ch; i++; col++; continue; }
        break;
      }
      add('num', value, sl, sc);
      continue;
    }

    if (isIdStart(c)) {
      const sl = line; const sc = col;
      let value = '';
      while (i < n && isIdPart(src.charAt(i))) { value += src.charAt(i); i++; col++; }
      add('ident', value, sl, sc);
      continue;
    }

    if (c === '/' && !canEndExpr(prev)) {
      const sl = line; const sc = col;
      let value = '';
      let inClass = false;
      i++; col++;
      while (i < n) {
        const ch = src.charAt(i);
        if (ch === '\\') {
          value += ch; i++; col++;
          if (i < n) { value += src.charAt(i); i++; col++; }
          continue;
        }
        if (ch === '\n') break;
        if (ch === '[') inClass = true;
        else if (ch === ']') inClass = false;
        else if (ch === '/' && !inClass) { i++; col++; break; }
        value += ch; i++; col++;
      }
      add('regex', value, sl, sc);
      continue;
    }

    add('punct', c, line, col);
    i++; col++;
  }

  return tokens;
}
