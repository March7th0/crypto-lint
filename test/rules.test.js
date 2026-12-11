'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lintSource, scanPaths, extractScriptBlocks } from '../src/scanner.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const execFileAsync = promisify(execFile);

function ruleIds(src) {
  return lintSource(src, 'sample.js').map(function (f) { return f.rule; });
}

const ALL_RULES = [
  'weak-hash',
  'password-hash-kdf',
  'ecb-mode',
  'static-iv',
  'no-authentication',
  'random-for-secret',
  'math-random-token',
  'hardcoded-secret',
  'weak-pbkdf2',
  'hardcoded-salt',
  'jwt-none-alg',
  'jwt-alg-confusion',
  'legacy-cipher',
  'plaintext-credential-compare',
  'missing-iv-decipher',
  'tls-skip-verify'
];

const CASES = [
  { rule: 'weak-hash',
    bad: "const h = crypto.createHash('md5').update(x).digest('hex');",
    good: "const h = crypto.createHash('sha256').update(x).digest('hex');" },
  { rule: 'password-hash-kdf',
    bad: "const passwordHash = crypto.createHash('sha256').update(pass).digest('hex');",
    good: "const digest = crypto.createHash('sha256').update(input).digest('hex');" },
  { rule: 'ecb-mode',
    bad: "const c = crypto.createCipheriv('aes-128-ecb', key, iv);",
    good: "const c = crypto.createCipheriv('aes-256-gcm', key, iv);" },
  { rule: 'static-iv',
    bad: "const c = crypto.createCipheriv('aes-256-gcm', key, '0123456789abcdef');",
    good: "const c = crypto.createCipheriv('aes-256-gcm', key, iv);" },
  { rule: 'no-authentication',
    bad: "const c = crypto.createCipheriv('aes-256-cbc', key, iv);",
    good: "const c = crypto.createCipheriv('aes-256-gcm', key, iv);" },
  { rule: 'random-for-secret',
    bad: "const secret = Math.random();",
    good: "const ratio = Math.random();" },
  { rule: 'math-random-token',
    bad: "const id = Math.random().toString(36);",
    good: "const id = crypto.randomUUID();" },
  { rule: 'hardcoded-secret',
    bad: "const apiKey = 'sk-live-9f3a2b7c4d5e6f708192';",
    good: "const apiKey = process.env.API_KEY;" },
  { rule: 'weak-pbkdf2',
    bad: "crypto.pbkdf2Sync(pass, salt, 1000, 32, 'sha256');",
    good: "crypto.pbkdf2Sync(pass, salt, 200000, 32, 'sha256');" },
  { rule: 'hardcoded-salt',
    bad: "crypto.pbkdf2Sync(pass, 'fixed-salt', 200000, 32, 'sha256');",
    good: "crypto.pbkdf2Sync(pass, salt, 200000, 32, 'sha256');" },
  { rule: 'jwt-none-alg',
    bad: "const opts = { alg: 'none' };",
    good: "const opts = { alg: 'HS256' };" },
  { rule: 'jwt-alg-confusion',
    bad: "const pem = '-----BEGIN PUBLIC KEY-----';\njwt.verify(token, pem, { algorithms: ['HS256'] });",
    good: "const pem = '-----BEGIN PUBLIC KEY-----';\njwt.verify(token, pem, { algorithms: ['RS256'] });" },
  { rule: 'legacy-cipher',
    bad: "const c = crypto.createCipheriv('des-ede3-cbc', key, iv);",
    good: "const c = crypto.createCipheriv('aes-256-gcm', key, iv);" },
  { rule: 'plaintext-credential-compare',
    bad: "if (password === inputPassword) { return true; }",
    good: "if (a === b) { return true; }" },
  { rule: 'missing-iv-decipher',
    bad: "const d = crypto.createDecipheriv('aes-256-gcm', key);",
    good: "const d = crypto.createDecipheriv('aes-256-gcm', key, iv);" },
  { rule: 'tls-skip-verify',
    bad: "https.request({ rejectUnauthorized: false }, cb);",
    good: "https.request({ rejectUnauthorized: true }, cb);" }
];

for (const c of CASES) {
  test(c.rule + ' 应命中不安全写法', function () {
    const found = ruleIds(c.bad);
    assert.ok(found.indexOf(c.rule) >= 0, '期望命中 ' + c.rule + '，实际: ' + found.join(', '));
  });

  test(c.rule + ' 不应误报安全写法', function () {
    const found = ruleIds(c.good);
    assert.equal(found.indexOf(c.rule), -1, '不应命中 ' + c.rule + '，实际: ' + found.join(', '));
  });
}

test('样例目录覆盖全部规则', function () {
  const result = scanPaths([path.join(root, 'samples')], { minSeverity: 'low' });
  const found = new Set(result.findings.map(function (f) { return f.rule; }));
  for (const id of ALL_RULES) {
    assert.ok(found.has(id), '样例未覆盖规则 ' + id);
  }
});

test('安全样例不应触发 critical 级规则', function () {
  const result = scanPaths([path.join(root, 'samples', 'secure-samples.js')], { minSeverity: 'low' });
  const critical = result.findings.filter(function (f) { return f.severity === 'critical'; });
  assert.equal(critical.length, 0, '安全样例出现 critical: ' + JSON.stringify(critical));
});

test('HTML 内联脚本会被扫描且行号对齐', function () {
  const html = '<html>\n<body>\n<script>\nconst apiKey = "abcdef1234567890";\n</script>\n</body>\n</html>';
  const blocks = extractScriptBlocks(html);
  assert.equal(blocks.length, 1);
  const findings = lintSource(blocks[0].code, 'x.html', blocks[0].lineOffset);
  const hit = findings.filter(function (f) { return f.rule === 'hardcoded-secret'; });
  assert.equal(hit.length, 1);
  assert.equal(hit[0].line, 4);
});

test('min-level 过滤生效', function () {
  const result = scanPaths([path.join(root, 'samples')], { minSeverity: 'critical' });
  for (const f of result.findings) {
    assert.equal(f.severity, 'critical');
  }
});

test('rule 过滤生效', function () {
  const result = scanPaths([path.join(root, 'samples')], { minSeverity: 'low', rule: 'ecb-mode' });
  assert.ok(result.findings.length > 0);
  for (const f of result.findings) assert.equal(f.rule, 'ecb-mode');
});

test('CLI 文本输出包含规则标识与修复建议', async function () {
  const res = await execFileAsync(process.execPath, [path.join(root, 'src', 'cli.js'), path.join(root, 'samples'), '--no-exit-code']);
  assert.ok(res.stdout.indexOf('crypto-lint') >= 0);
  assert.ok(res.stdout.indexOf('ecb-mode') >= 0);
  assert.ok(res.stdout.indexOf('→') >= 0);
});

test('CLI JSON 输出可解析', async function () {
  const res = await execFileAsync(process.execPath, [path.join(root, 'src', 'cli.js'), path.join(root, 'samples'), '--json', '--no-exit-code']);
  const parsed = JSON.parse(res.stdout);
  assert.ok(Array.isArray(parsed.findings));
  assert.ok(parsed.findings.length > 0);
  assert.ok(parsed.findings[0].rule);
  assert.ok(parsed.findings[0].file);
});

test('CLI 存在高危问题时退出码为 1', async function () {
  try {
    await execFileAsync(process.execPath, [path.join(root, 'src', 'cli.js'), path.join(root, 'samples')]);
    assert.fail('应当以退出码 1 结束');
  } catch (err) {
    assert.equal(err.code, 1);
  }
});
