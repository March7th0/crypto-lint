'use strict';

export const SEVERITY_ORDER = { low: 1, medium: 2, high: 3, critical: 4 };
export const SEVERITY_NAMES = ['low', 'medium', 'high', 'critical'];

const SECRET_NAME_RE = /(pass|pwd|passwd|secret|token|apikey|api_key|accesskey|access_key|privatekey|private_key|signingkey|encryptionkey|clientsecret|client_secret|salt|nonce|seed)/i;
const PLACEHOLDER_RE = /(your|example|placeholder|changeme|xxxx|\.\.\.|<[^>]*>|\\\$\{)/i;
const KEY_PREFIX_RE = /(sk-[A-Za-z0-9_-]{8,}|AKIA[0-9A-Z]{12,}|AIza[0-9A-Za-z_-]{10,}|ghp_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{8,}|eyJ[A-Za-z0-9_-]{10,})/;

function isIdent(t) {
  return !!t && t.type === 'ident';
}

function isStr(t) {
  return !!t && t.type === 'str';
}

function isNum(t) {
  return !!t && t.type === 'num';
}

function isPunct(t, v) {
  return !!t && t.type === 'punct' && (v === undefined || t.value === v);
}

// 取实参的字面量值（非字面量返回 null）
function literalOf(arg) {
  if (!arg || arg.length !== 1) return null;
  if (isStr(arg[0])) return { kind: 'str', value: arg[0].value };
  if (isNum(arg[0])) return { kind: 'num', value: Number(arg[0].value) };
  return null;
}

// 解析实参的字面量值：直接字面量，或同文件内 const NAME = '字面量' 的简单绑定
function resolveLiteral(ctx, arg) {
  const direct = literalOf(arg);
  if (direct) return direct;
  if (!arg || arg.length !== 1 || !isIdent(arg[0])) return null;
  const name = arg[0].value;
  const tokens = ctx.tokens;
  for (let i = 0; i + 2 < tokens.length; i++) {
    if (!isIdent(tokens[i]) || tokens[i].value !== name) continue;
    if (!isPunct(tokens[i + 1], '=')) continue;
    if (!isStr(tokens[i + 2])) continue;
    return { kind: 'str', value: tokens[i + 2].value };
  }
  return null;
}

// 取出 callee 之后的调用实参（按顶层逗号切分）
function callArgs(tokens, idx) {
  let j = idx + 1;
  if (!tokens[j] || tokens[j].value !== '(') return null;
  const args = [];
  let cur = [];
  let depth = 1;
  for (let k = j + 1; k < tokens.length; k++) {
    const t = tokens[k];
    const v = t.value;
    if (v === '(' || v === '[' || v === '{') { depth++; cur.push(t); continue; }
    if (v === ')' || v === ']' || v === '}') {
      depth--;
      if (depth === 0) {
        if (cur.length) args.push(cur);
        return args;
      }
      cur.push(t);
      continue;
    }
    if (v === ',' && depth === 1) { args.push(cur); cur = []; continue; }
    cur.push(t);
  }
  return null;
}

// 取赋值左侧的变量名：const token = ... / this.token = ...
function assignedName(tokens, idx) {
  for (let k = idx - 1; k >= 0; k--) {
    const t = tokens[k];
    if (t.value === '=') {
      const prev2 = tokens[k - 1];
      if (prev2 && prev2.type === 'punct' && '=!<>+-*/%&|^'.indexOf(prev2.value) >= 0) return null;
      const prev = tokens[k - 1];
      if (prev && prev.type === 'ident') return prev.value;
      return null;
    }
    if (t.value === ';' || t.value === '{' || t.value === '}' || t.value === '(' || t.value === ',' || t.value === '=>') return null;
  }
  return null;
}

function isMemberCall(tokens, idx) {
  return !!tokens[idx - 1] && tokens[idx - 1].type === 'punct' && tokens[idx - 1].value === '.';
}

// 回溯到包含该表达式的函数名（function foo(){} 或 const foo = () => {}）
function enclosingName(tokens, idx) {
  const start = Math.max(0, idx - 40);
  for (let k = idx - 1; k >= start; k--) {
    const t = tokens[k];
    if (t.type !== 'ident') continue;
    const nxt = tokens[k + 1];
    if (!nxt) continue;
    if (nxt.value === '=>') return t.value;
    if (nxt.value === '(') {
      const prev = tokens[k - 1];
      if (prev && prev.value === 'function') return t.value;
    }
    if (nxt.value === '=') {
      for (let m = k + 2; m < Math.min(tokens.length, k + 8); m++) {
        if (tokens[m].value === '=>') return t.value;
        if (tokens[m].value === ';' || tokens[m].value === '{') break;
      }
    }
  }
  return null;
}

// 遍历所有以指定名字调用的函数
function eachCall(ctx, names, fn) {
  const tokens = ctx.tokens;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'ident' || names.indexOf(t.value) < 0) continue;
    const args = callArgs(tokens, i);
    if (!args) continue;
    fn(i, args);
  }
}

// 遍历所有满足条件的调用（按名字谓词）
function eachCallMatch(ctx, predicate, fn) {
  const tokens = ctx.tokens;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'ident' || !predicate(t.value)) continue;
    const args = callArgs(tokens, i);
    if (!args) continue;
    fn(i, args);
  }
}

// 遍历所有标识符
function eachIdent(ctx, name, fn) {
  const tokens = ctx.tokens;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type === 'ident' && tokens[i].value === name) fn(i);
  }
}

// 遍历所有字符串字面量
function eachStr(ctx, fn) {
  const tokens = ctx.tokens;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type === 'str') fn(tokens[i], i);
  }
}

// 查找 key: value 形式的属性
function findKeyValue(tokens, key, value) {
  for (let i = 0; i < tokens.length; i++) {
    if (!isIdent(tokens[i]) || tokens[i].value !== key) continue;
    let k = i + 1;
    let guard = 0;
    let ok = false;
    while (k < tokens.length && guard < 8) {
      const t = tokens[k];
      if (t.type === 'punct' && (t.value === ':' || t.value === '=')) { ok = true; break; }
      if (t.type === 'punct' && (t.value === ';' || t.value === '{' || t.value === '}' || t.value === ')' || t.value === '(' || t.value === ',')) break;
      k++; guard++;
    }
    if (!ok) continue;
    const nxt = tokens[k + 1];
    if (!nxt) continue;
    if (value === true) return i;
    if (nxt.type === 'str' && nxt.value === value) return i;
    if (nxt.type === 'ident' && nxt.value === value) return i;
  }
  return -1;
}

// 查找 key: [ ... value ... ] 形式的数组属性
function findArrayValue(tokens, key, value) {
  for (let i = 0; i < tokens.length; i++) {
    if (!isIdent(tokens[i]) || tokens[i].value !== key) continue;
    let k = i + 1;
    let guard = 0;
    let found = false;
    while (k < tokens.length && guard < 10) {
      if (isPunct(tokens[k], '[')) { found = true; break; }
      if (isPunct(tokens[k], ';') || isPunct(tokens[k], '{') || isPunct(tokens[k], '}') || isPunct(tokens[k], ')')) break;
      k++; guard++;
    }
    if (!found) continue;
    let j = k + 1;
    let depth = 1;
    while (j < tokens.length && depth > 0) {
      const t = tokens[j];
      if (isPunct(t, '[')) depth++;
      else if (isPunct(t, ']')) { depth--; if (depth === 0) break; }
      else if (depth === 1 && t.type === 'str' && (value === true || t.value === value)) return i;
      j++;
    }
  }
  return -1;
}

export const RULES = [
  {
    id: 'weak-hash',
    severity: 'high',
    title: '使用已弃用的弱哈希算法',
    detail: 'MD5 / SHA-1 / MD4 不适合安全用途，存在碰撞与伪造风险。',
    fix: '改用 SHA-256 及以上；口令场景改用 argon2 / bcrypt / scrypt / PBKDF2。',
    scan: function (ctx) {
      eachCall(ctx, ['createHash', 'createHmac'], function (idx, args) {
        const lit = literalOf(args[0]);
        if (!lit || lit.kind !== 'str') return;
        const n = lit.value.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (n === 'md5' || n === 'sha1' || n === 'md4' || n === 'sha') {
          ctx.report(ctx.rule, ctx.tokens[idx], '摘要算法 ' + lit.value + ' 已不适用于安全用途');
        }
      });
      eachCall(ctx, ['MD5', 'SHA1'], function (idx) {
        if (!isMemberCall(ctx.tokens, idx)) return;
        ctx.report(ctx.rule, ctx.tokens[idx], '调用 ' + ctx.tokens[idx].value + ' 生成摘要');
      });
    }
  },
  {
    id: 'password-hash-kdf',
    severity: 'medium',
    title: '口令使用了快速哈希',
    detail: '快速哈希（SHA-256 等）不适合口令存储，缺少盐与可调成本。',
    fix: '使用 argon2id / bcrypt / scrypt，或 PBKDF2 配合随机盐与足够迭代次数。',
    scan: function (ctx) {
      eachCall(ctx, ['createHash'], function (idx, args) {
        const lit = literalOf(args[0]);
        if (!lit || lit.kind !== 'str') return;
        const n = lit.value.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (n !== 'sha256' && n !== 'sha384' && n !== 'sha512') return;
        const name = assignedName(ctx.tokens, idx) || '';
        const fnName = enclosingName(ctx.tokens, idx) || '';
        const credRe = /(pass|pwd|credential)/i;
        const byName = credRe.test(name) || credRe.test(fnName);
        const byContext = /(hash|digest)/i.test(name + ' ' + fnName) && /(password|passwd|pwd)/i.test(ctx.src);
        if (byName || byContext) {
          ctx.report(ctx.rule, ctx.tokens[idx], '口令哈希使用了快速哈希 ' + lit.value);
        }
      });
    }
  },
  {
    id: 'ecb-mode',
    severity: 'high',
    title: '使用 ECB 模式',
    detail: 'ECB 模式下相同明文块产生相同密文块，泄露数据结构。',
    fix: '改用 GCM 或 ChaCha20-Poly1305 等 AEAD 模式。',
    scan: function (ctx) {
      eachCall(ctx, ['createCipheriv', 'createDecipheriv', 'createCipher'], function (idx, args) {
        const lit = literalOf(args[0]);
        if (!lit || lit.kind !== 'str') return;
        if (/ecb/i.test(lit.value)) {
          ctx.report(ctx.rule, ctx.tokens[idx], '使用了 ECB 模式：' + lit.value);
        }
      });
    }
  },
  {
    id: 'static-iv',
    severity: 'high',
    title: 'IV / nonce 为硬编码常量',
    detail: '复用固定 IV 会让相同明文产生相同密文，并可能泄露密钥流信息。',
    fix: '每次加密生成随机 IV 并随密文一起存储。',
    scan: function (ctx) {
      eachCall(ctx, ['createCipheriv'], function (idx, args) {
        if (args.length < 3) return;
        const lit = resolveLiteral(ctx, args[2]);
        if (lit && (lit.kind === 'str' || lit.kind === 'num')) {
          ctx.report(ctx.rule, ctx.tokens[idx], 'IV 为硬编码常量');
        }
      });
    }
  },
  {
    id: 'no-authentication',
    severity: 'medium',
    title: '使用无认证的加密算法',
    detail: '非 AEAD 算法不提供密文完整性，攻击者可篡改密文。',
    fix: '改用 aes-256-gcm / chacha20-poly1305，并校验认证标签。',
    scan: function (ctx) {
      eachCall(ctx, ['createCipheriv'], function (idx, args) {
        const lit = literalOf(args[0]);
        if (!lit || lit.kind !== 'str') return;
        const v = lit.value.toLowerCase();
        if (/(gcm|poly1305|ccm|ocb)$/.test(v)) return;
        ctx.report(ctx.rule, ctx.tokens[idx], '使用了非 AEAD 算法 ' + lit.value + '，密文缺少完整性保护');
      });
    }
  },
  {
    id: 'random-for-secret',
    severity: 'high',
    title: '用 Math.random() 生成密钥类数据',
    detail: 'Math.random() 是可预测的伪随机数，不能用于密钥、令牌或 nonce。',
    fix: '使用 crypto.randomBytes / crypto.getRandomValues 生成随机值。',
    scan: function (ctx) {
      eachCall(ctx, ['random'], function (idx) {
        if (!isMemberCall(ctx.tokens, idx)) return;
        const owner = ctx.tokens[idx - 2];
        if (!owner || owner.type !== 'ident' || owner.value !== 'Math') return;
        const name = assignedName(ctx.tokens, idx) || '';
        if (/(token|secret|key|iv|nonce|salt|otp|pass|sign|seed)/i.test(name)) {
          ctx.report(ctx.rule, ctx.tokens[idx], '用 Math.random() 生成与密钥/令牌相关的值：' + name);
        }
      });
    }
  },
  {
    id: 'math-random-token',
    severity: 'high',
    title: '用 Math.random().toString(36) 生成标识',
    detail: '这是常见的不可预测令牌写法，实际可被推断。',
    fix: '使用 crypto.randomUUID() 或 crypto.randomBytes(32).toString("hex")。',
    scan: function (ctx) {
      eachCall(ctx, ['toString'], function (idx, args) {
        if (!isMemberCall(ctx.tokens, idx)) return;
        let randomIdx = -1;
        for (let k = idx - 2; k >= Math.max(0, idx - 6); k--) {
          const t = ctx.tokens[k];
          if (t.type === 'ident' && t.value === 'random' && ctx.tokens[k + 1] && ctx.tokens[k + 1].value === '(') { randomIdx = k; break; }
        }
        if (randomIdx < 0) return;
        const radix = literalOf(args[0]);
        if (!radix || radix.kind !== 'num' || radix.value !== 36) return;
        // 与 random-for-secret 去重：赋值变量名取自 Math.random() 那一侧，
        // 变量名已表明是密钥/令牌时由 random-for-secret 报告，本规则不再重复报
        const name = assignedName(ctx.tokens, randomIdx) || '';
        if (/(token|secret|key|iv|nonce|salt|otp|pass|sign)/i.test(name)) return;
        ctx.report(ctx.rule, ctx.tokens[idx], 'Math.random().toString(36) 常用于生成可预测的令牌/ID');
      });
    }
  },
  {
    id: 'hardcoded-secret',
    severity: 'critical',
    title: '疑似硬编码密钥或凭据',
    detail: '密钥写进源码会随仓库、分发包与日志一起泄露。',
    fix: '改为从环境变量或密钥管理服务读取，并轮换已泄露的密钥。',
    scan: function (ctx) {
      const tokens = ctx.tokens;
      const storageKeys = {};
      const reportedStrs = new Set();
      eachCall(ctx, ['getItem', 'setItem', 'removeItem'], function (idx, args) {
        const owner = ctx.tokens[idx - 2];
        if (!owner || owner.type !== 'ident' || owner.value.toLowerCase() !== 'localstorage') return;
        if (!args[0] || args[0].length !== 1 || !isIdent(args[0][0])) return;
        storageKeys[args[0][0].value] = true;
      });
      for (let i = 0; i + 2 < tokens.length; i++) {
        if (!isIdent(tokens[i])) continue;
        if (!isPunct(tokens[i + 1], '=')) continue;
        if (!isStr(tokens[i + 2])) continue;
        const name = tokens[i].value;
        const value = tokens[i + 2].value;
        if (storageKeys[name]) continue;
        if (!SECRET_NAME_RE.test(name)) continue;
        if (value.length < 6) continue;
        if (PLACEHOLDER_RE.test(value)) continue;
        ctx.report(ctx.rule, tokens[i], '疑似硬编码密钥/凭据：' + name);
        reportedStrs.add(tokens[i + 2]);
      }
      eachStr(ctx, function (tok) {
        if (reportedStrs.has(tok)) return;
        if (KEY_PREFIX_RE.test(tok.value)) {
          ctx.report(ctx.rule, tok, '字符串包含疑似真实密钥前缀（' + tok.value.slice(0, 6) + '...）');
        }
      });
    }
  },
  {
    id: 'weak-pbkdf2',
    severity: 'high',
    title: 'PBKDF2 参数过弱',
    detail: '迭代次数过低或摘要算法过弱，无法抵抗离线爆破。',
    fix: '迭代次数不低于 100000，摘要使用 sha-256 或更强算法。',
    scan: function (ctx) {
      eachCall(ctx, ['pbkdf2', 'pbkdf2Sync'], function (idx, args) {
        const reasons = [];
        const iter = args[2] ? literalOf(args[2]) : null;
        if (iter && iter.kind === 'num' && iter.value < 100000) {
          reasons.push('迭代次数 ' + iter.value + ' 过低');
        }
        const digest = args[4] ? literalOf(args[4]) : null;
        if (digest && digest.kind === 'str' && /^(md5|sha1)$/i.test(digest.value)) {
          reasons.push('摘要算法 ' + digest.value + ' 过弱');
        }
        if (reasons.length) ctx.report(ctx.rule, ctx.tokens[idx], reasons.join('，'));
      });
    }
  },
  {
    id: 'hardcoded-salt',
    severity: 'medium',
    title: 'PBKDF2 盐为硬编码常量',
    detail: '固定盐会让相同口令产生相同哈希，便于彩虹表攻击。',
    fix: '为每个用户生成随机盐并随哈希一起存储。',
    scan: function (ctx) {
      eachCall(ctx, ['pbkdf2', 'pbkdf2Sync'], function (idx, args) {
        const salt = args[1] ? literalOf(args[1]) : null;
        if (salt && salt.kind === 'str') {
          ctx.report(ctx.rule, ctx.tokens[idx], 'PBKDF2 的盐为硬编码常量');
        }
      });
    }
  },
  {
    id: 'jwt-none-alg',
    severity: 'critical',
    title: 'JWT 使用 alg=none',
    detail: 'alg=none 时签名可被完全绕过，任何人可伪造任意身份。',
    fix: '固定允许的算法列表，并拒绝 none。',
    scan: function (ctx) {
      const a = findKeyValue(ctx.tokens, 'alg', 'none');
      if (a >= 0) ctx.report(ctx.rule, ctx.tokens[a], 'JWT 算法为 none，签名可被绕过');
      const b = findArrayValue(ctx.tokens, 'algorithms', 'none');
      if (b >= 0) ctx.report(ctx.rule, ctx.tokens[b], 'JWT algorithms 白名单包含 none');
    }
  },
  {
    id: 'jwt-alg-confusion',
    severity: 'high',
    title: 'JWT 算法混淆风险',
    detail: '用公钥配合 HMAC 验签时，攻击者可把公钥当 HMAC 密钥伪造令牌。',
    fix: '显式限定算法列表，或改用非对称算法并校验密钥类型。',
    scan: function (ctx) {
      if (ctx.src.indexOf('BEGIN PUBLIC KEY') < 0) return;
      eachCallMatch(ctx, function (name) { return /verify$/i.test(name); }, function (idx, args) {
        for (let a = 0; a < args.length; a++) {
          const arg = args[a];
          for (let k = 0; k < arg.length; k++) {
            if (!isIdent(arg[k]) || arg[k].value !== 'algorithms') continue;
            for (let j = k + 1; j < arg.length && j < k + 12; j++) {
              if (arg[j].type === 'str' && /^HS/i.test(arg[j].value)) {
                ctx.report(ctx.rule, ctx.tokens[idx], '公钥环境下使用 HMAC 算法 ' + arg[j].value + ' 验签');
                return;
              }
            }
          }
        }
      });
    }
  },
  {
    id: 'legacy-cipher',
    severity: 'high',
    title: '使用过时算法',
    detail: 'DES / 3DES / RC4 / Blowfish 等已不安全。',
    fix: '改用 AES-256 或 ChaCha20-Poly1305。',
    scan: function (ctx) {
      eachCall(ctx, ['createCipheriv', 'createDecipheriv', 'createCipher', 'createHash', 'createHmac'], function (idx, args) {
        const lit = literalOf(args[0]);
        if (!lit || lit.kind !== 'str') return;
        if (/^(des|des-ede3|rc2|rc4|bf|blowfish|idea|md4)/i.test(lit.value)) {
          ctx.report(ctx.rule, ctx.tokens[idx], '使用了过时算法 ' + lit.value);
        }
      });
    }
  },
  {
    id: 'plaintext-credential-compare',
    severity: 'medium',
    title: '直接比较凭据',
    detail: '直接用 == 比较口令或令牌既暴露明文，又不抗时序攻击。',
    fix: '先做哈希，再用 crypto.timingSafeEqual 比较。',
    scan: function (ctx) {
      const tokens = ctx.tokens;
      for (let i = 0; i + 2 < tokens.length; i++) {
        if (!isIdent(tokens[i])) continue;
        if (!isPunct(tokens[i + 1], '=')) continue;
        let j = i + 1;
        let eq = 0;
        while (j < tokens.length && isPunct(tokens[j], '=')) { eq++; j++; }
        if (eq < 2 || eq > 3) continue;
        const right = tokens[j];
        if (!right || !isIdent(right)) continue;
        const a = tokens[i].value;
        const b = right.value;
        const literalish = /^(true|false|null|undefined|nan)$/i;
        if (literalish.test(a) || literalish.test(b)) continue;
        const cred = /(pass|pwd|secret|token|sign|apikey|api_key)/i;
        if (cred.test(a) || cred.test(b)) {
          ctx.report(ctx.rule, tokens[i], '直接比较凭据变量 ' + a + ' / ' + b);
        }
      }
    }
  },
  {
    id: 'missing-iv-decipher',
    severity: 'high',
    title: '解密缺少 IV 参数',
    detail: 'createDecipheriv 不传 IV 通常意味着解密路径与加密路径不匹配。',
    fix: '显式传入并校验 IV 与认证标签。',
    scan: function (ctx) {
      eachCall(ctx, ['createDecipheriv'], function (idx, args) {
        if (args.length < 3) {
          ctx.report(ctx.rule, ctx.tokens[idx], 'createDecipheriv 缺少 IV 参数');
        }
      });
    }
  },
  {
    id: 'tls-skip-verify',
    severity: 'critical',
    title: '关闭了 TLS 证书校验',
    detail: '关闭校验后中间人可截获并篡改全部流量。',
    fix: '保持 rejectUnauthorized 为 true，必要时配置受信任 CA。',
    scan: function (ctx) {
      const a = findKeyValue(ctx.tokens, 'rejectUnauthorized', 'false');
      if (a >= 0) ctx.report(ctx.rule, ctx.tokens[a], '设置了 rejectUnauthorized: false');
      eachIdent(ctx, 'NODE_TLS_REJECT_UNAUTHORIZED', function (idx) {
        if (isPunct(ctx.tokens[idx + 1], '=') && isStr(ctx.tokens[idx + 2]) && ctx.tokens[idx + 2].value === '0') {
          ctx.report(ctx.rule, ctx.tokens[idx], '通过 NODE_TLS_REJECT_UNAUTHORIZED=0 关闭了证书校验');
        }
      });
    }
  }
];
