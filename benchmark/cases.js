// crypto-lint 标注评测集
//
// 每个用例是一段独立源码，expected 是人工标注的「应当报告的规则集合」（可带行号）。
// 标注依据：规则在 README 中声明的触发条件 + 独立的安全判断。标注在运行工具之前完成，
// 运行后若修订标注，会在 benchmark/results.md 的「标注修订记录」中逐条说明。
//
// group：
//   positive    工具声明覆盖范围内的真实误用，计入指标
//   negative    安全写法，期望零报告，计入指标
//   blind       真实误用，但落在词法级工具的设计盲区，计入「理想召回」而不计入主指标
//   undecidable 安全性取决于运行期取值，不计入指标
//   disputed    规则触发与安全判断存在分歧，不计入指标

export const CASES = [
  {
    id: "P01",
    group: "positive",
    code: "const h = crypto.createHash('md5').update(buf).digest('hex');",
    expected: [{ rule: "weak-hash", line: 1 }],
    why: "MD5 摘要，安全用途下已不可用"
  },
  {
    id: "P02",
    group: "positive",
    code: "const h = crypto.createHash('sha1').update(buf).digest('hex');",
    expected: [{ rule: "weak-hash", line: 1 }],
    why: "SHA-1 摘要，存在碰撞风险"
  },
  {
    id: "P03",
    group: "positive",
    code: "const mac = crypto.createHmac('md5', key).update(msg).digest('hex');",
    expected: [{ rule: "weak-hash", line: 1 }],
    why: "HMAC-MD5，底层摘要过弱"
  },
  {
    id: "P04",
    group: "positive",
    code: "const h = CryptoJS.MD5(data).toString();",
    expected: [{ rule: "weak-hash", line: 1 }],
    why: "crypto-js 的 MD5 成员调用"
  },
  {
    id: "P05",
    group: "positive",
    code: "const passwordHash = crypto.createHash('sha256').update(password).digest('hex');",
    expected: [{ rule: "password-hash-kdf", line: 1 }],
    why: "口令用快速哈希，变量名已表明是口令"
  },
  {
    id: "P06",
    group: "positive",
    code: `function hashPassword(pw) {
  return crypto.createHash('sha256').update(pw).digest('hex');
}`,
    expected: [{ rule: "password-hash-kdf", line: 2 }],
    why: "口令用快速哈希，函数名已表明是口令"
  },
  {
    id: "P07",
    group: "positive",
    code: "const c = crypto.createCipheriv('aes-128-ecb', key, null);",
    expected: [{ rule: "ecb-mode", line: 1 }, { rule: "no-authentication", line: 1 }],
    why: "ECB 模式，同时缺少完整性保护"
  },
  {
    id: "P08",
    group: "positive",
    code: "const c = crypto.createCipher('aes-256-ecb', key);",
    expected: [{ rule: "ecb-mode", line: 1 }],
    why: "已弃用的 createCipher + ECB"
  },
  {
    id: "P09",
    group: "positive",
    code: "const c = crypto.createCipheriv('aes-256-gcm', key, '0123456789abcdef');",
    expected: [{ rule: "static-iv", line: 1 }],
    why: "IV 为字面量常量"
  },
  {
    id: "P10",
    group: "positive",
    code: `const FIXED_IV = '0123456789abcdef';
const c = crypto.createCipheriv('aes-256-gcm', key, FIXED_IV);`,
    expected: [{ rule: "static-iv", line: 2 }],
    why: "IV 来自同文件常量绑定"
  },
  {
    id: "P11",
    group: "positive",
    code: "const c = crypto.createCipheriv('aes-256-cbc', key, iv);",
    expected: [{ rule: "no-authentication", line: 1 }],
    why: "CBC 无认证标签"
  },
  {
    id: "P12",
    group: "positive",
    code: "const token = Math.random().toString(36).slice(2);",
    expected: [{ rule: "random-for-secret", line: 1 }],
    why: "令牌由 Math.random 生成"
  },
  {
    id: "P13",
    group: "positive",
    code: "const sessionSecret = Math.random();",
    expected: [{ rule: "random-for-secret", line: 1 }],
    why: "密钥类数据由 Math.random 生成"
  },
  {
    id: "P14",
    group: "positive",
    code: "const id = Math.random().toString(36);",
    expected: [{ rule: "math-random-token", line: 1 }],
    why: "可预测的随机标识写法"
  },
  {
    id: "P15",
    group: "positive",
    code: "const apiKey = 'sk-live-9f3a2b7c4d5e6f708192a3b4';",
    expected: [{ rule: "hardcoded-secret", line: 1 }],
    why: "硬编码密钥，且带真实密钥前缀（只有一处问题）"
  },
  {
    id: "P16",
    group: "positive",
    code: "const JWT_SECRET = 'super-secret-value-2026';",
    expected: [{ rule: "hardcoded-secret", line: 1 }],
    why: "硬编码签名密钥"
  },
  {
    id: "P17",
    group: "positive",
    code: "const AWS_KEY = 'AKIAIOSFODNN7EXAMPLE';",
    expected: [{ rule: "hardcoded-secret", line: 1 }],
    why: "带 AWS 访问密钥前缀的硬编码凭据"
  },
  {
    id: "P18",
    group: "positive",
    code: "const dk = crypto.pbkdf2Sync(pw, salt, 1000, 32, 'sha256');",
    expected: [{ rule: "weak-pbkdf2", line: 1 }],
    why: "PBKDF2 迭代次数过低"
  },
  {
    id: "P19",
    group: "positive",
    code: "const dk = crypto.pbkdf2Sync(pw, salt, 200000, 32, 'sha1');",
    expected: [{ rule: "weak-pbkdf2", line: 1 }],
    why: "PBKDF2 摘要算法过弱"
  },
  {
    id: "P20",
    group: "positive",
    code: "const dk = crypto.pbkdf2Sync(pw, 'fixed-salt', 200000, 32, 'sha256');",
    expected: [{ rule: "hardcoded-salt", line: 1 }],
    why: "PBKDF2 盐为字面量"
  },
  {
    id: "P21",
    group: "positive",
    code: "const opts = { alg: 'none' };",
    expected: [{ rule: "jwt-none-alg", line: 1 }],
    why: "JWT alg=none"
  },
  {
    id: "P22",
    group: "positive",
    code: "const ok = jwt.verify(token, key, { algorithms: ['none'] });",
    expected: [{ rule: "jwt-none-alg", line: 1 }],
    why: "算法白名单包含 none"
  },
  {
    id: "P23",
    group: "positive",
    code: `const pem = '-----BEGIN PUBLIC KEY-----';
const ok = jwt.verify(token, pem, { algorithms: ['HS256'] });`,
    expected: [{ rule: "jwt-alg-confusion", line: 2 }],
    why: "公钥 + HMAC 验签，存在算法混淆"
  },
  {
    id: "P24",
    group: "positive",
    code: "const c = crypto.createCipheriv('des-ede3-cbc', key, iv);",
    expected: [{ rule: "legacy-cipher", line: 1 }, { rule: "no-authentication", line: 1 }],
    why: "3DES 过时，且无完整性保护"
  },
  {
    id: "P25",
    group: "positive",
    code: `if (password === inputPassword) {
  return true;
}`,
    expected: [{ rule: "plaintext-credential-compare", line: 1 }],
    why: "口令直接比较"
  },
  {
    id: "P26",
    group: "positive",
    code: "const d = crypto.createDecipheriv('aes-256-gcm', key);",
    expected: [{ rule: "missing-iv-decipher", line: 1 }],
    why: "解密缺少 IV"
  },
  {
    id: "P27",
    group: "positive",
    code: "const req = https.request({ rejectUnauthorized: false });",
    expected: [{ rule: "tls-skip-verify", line: 1 }],
    why: "关闭证书校验"
  },
  {
    id: "P28",
    group: "positive",
    code: "process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';",
    expected: [{ rule: "tls-skip-verify", line: 1 }],
    why: "用环境变量关闭证书校验"
  },
  {
    id: "P29",
    group: "positive",
    code: "const c = crypto.createCipheriv('aes-128-ecb', key, '0000000000000000');",
    expected: [{ rule: "ecb-mode", line: 1 }, { rule: "static-iv", line: 1 }, { rule: "no-authentication", line: 1 }],
    why: "ECB + 固定 IV + 无认证，三条同时成立"
  },
  {
    id: "P30",
    group: "positive",
    code: `const a = crypto.createHash('md5').update(x).digest('hex');
const b = crypto.createHash('sha1').update(y).digest('hex');`,
    expected: [{ rule: "weak-hash", line: 1 }, { rule: "weak-hash", line: 2 }],
    why: "同一规则两处调用，应各报一次"
  },
  {
    id: "P31",
    group: "positive",
    code: "const h = crypto.createHash('md4').update(x).digest('hex');",
    expected: [{ rule: "weak-hash", line: 1 }, { rule: "legacy-cipher", line: 1 }],
    why: "MD4 同时命中弱哈希与过时算法两条规则"
  },
  {
    id: "P32",
    group: "positive",
    code: "const nonce = Math.random().toString(36);",
    expected: [{ rule: "random-for-secret", line: 1 }],
    why: "nonce 由 Math.random 生成（与 math-random-token 规则重叠，按 random-for-secret 的触发条件归因）"
  },
  {
    id: "N01",
    group: "negative",
    code: "const h = crypto.createHash('sha256').update(buf).digest('hex');",
    expected: [],
    why: "SHA-256 摘要"
  },
  {
    id: "N02",
    group: "negative",
    code: `const iv = crypto.randomBytes(12);
const c = crypto.createCipheriv('aes-256-gcm', key, iv);`,
    expected: [],
    why: "随机 IV + AEAD"
  },
  {
    id: "N03",
    group: "negative",
    code: "const token = crypto.randomBytes(32).toString('hex');",
    expected: [],
    why: "令牌用密码学随机数"
  },
  {
    id: "N04",
    group: "negative",
    code: "const apiKey = process.env.API_KEY;",
    expected: [],
    why: "密钥从环境变量读取"
  },
  {
    id: "N05",
    group: "negative",
    code: "const passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');",
    expected: [],
    why: "口令用 scrypt"
  },
  {
    id: "N06",
    group: "negative",
    code: "const dk = crypto.pbkdf2Sync(pw, crypto.randomBytes(16), 200000, 32, 'sha256');",
    expected: [],
    why: "随机盐 + 足够迭代"
  },
  {
    id: "N07",
    group: "negative",
    code: "const ok = jwt.verify(token, pem, { algorithms: ['RS256'] });",
    expected: [],
    why: "非对称算法白名单"
  },
  {
    id: "N08",
    group: "negative",
    code: "const req = https.request({ rejectUnauthorized: true });",
    expected: [],
    why: "保持证书校验"
  },
  {
    id: "N09",
    group: "negative",
    code: "const jitter = Math.random() * 100;",
    expected: [],
    why: "Math.random 用于与安全无关的抖动"
  },
  {
    id: "N10",
    group: "negative",
    code: `// 历史代码曾用 createHash('md5')，现已移除
const version = 2;`,
    expected: [],
    why: "注释里的不安全写法不应报"
  },
  {
    id: "N11",
    group: "negative",
    code: "const digest = crypto.createHash('sha256').update(fileBytes).digest('hex');",
    expected: [],
    why: "文件摘要，非口令场景"
  },
  {
    id: "N12",
    group: "negative",
    code: `const a = crypto.createHash('sha256').update(x).digest();
const b = crypto.createHash('sha256').update(y).digest();
return crypto.timingSafeEqual(a, b);`,
    expected: [],
    why: "先哈希再定长比较"
  },
  {
    id: "N13",
    group: "negative",
    code: "const apiKey = 'your-api-key-here';",
    expected: [],
    why: "占位符不是真实密钥"
  },
  {
    id: "N14",
    group: "negative",
    code: "const c = crypto.createCipheriv('chacha20-poly1305', key, iv);",
    expected: [],
    why: "ChaCha20-Poly1305 属 AEAD"
  },
  {
    id: "N15",
    group: "negative",
    code: "const mac = crypto.createHmac('sha512', key).update(msg).digest('hex');",
    expected: [],
    why: "HMAC-SHA512"
  },
  {
    id: "N16",
    group: "negative",
    code: "const id = crypto.randomUUID();",
    expected: [],
    why: "randomUUID"
  },
  {
    id: "N17",
    group: "negative",
    code: `/* createCipheriv('aes-128-ecb', key, iv) */
const x = 1;`,
    expected: [],
    why: "块注释里的写法不应报"
  },
  {
    id: "N18",
    group: "negative",
    code: "console.log('migrated from md5 to sha256');",
    expected: [],
    why: "日志字符串提到 md5 不应报"
  },
  {
    id: "N19",
    group: "negative",
    code: "const token = Buffer.from(userId).toString('base64');",
    expected: [],
    why: "base64 编码不是随机数问题（虽然令牌本身可预测，但不属于本工具规则范围）"
  },
  {
    id: "N20",
    group: "negative",
    code: "const progress = Math.random() * 100;",
    expected: [],
    why: "进度条随机"
  },
  {
    id: "N21",
    group: "negative",
    code: `if (tokenCount === maxTokens) {
  return false;
}`,
    expected: [],
    why: "比较的是计数而非凭据，名称里含 token 属误报风险"
  },
  {
    id: "N22",
    group: "negative",
    code: "const tokenEndpoint = 'https://api.internal/auth/token';",
    expected: [],
    why: "URL 里的 token 字样不是密钥"
  },
  {
    id: "N23",
    group: "negative",
    code: "const passwordHint = '请输入至少 8 位字符';",
    expected: [],
    why: "提示文案不是口令"
  },
  {
    id: "N24",
    group: "negative",
    code: "const keyframe = Math.random();",
    expected: [],
    why: "动画关键帧与密钥无关"
  },
  {
    id: "N25",
    group: "negative",
    code: `const c = crypto.createCipheriv('aes-256-gcm', key, iv);
const tag = c.getAuthTag();`,
    expected: [],
    why: "AEAD 且取认证标签"
  },
  {
    id: "B01",
    group: "blind",
    code: `const { createHash: h } = require('node:crypto');
const digest = h('md5').update(x).digest('hex');`,
    expected: [{ rule: "weak-hash", line: 2 }],
    why: "解构重命名后调用名不再是 createHash"
  },
  {
    id: "B02",
    group: "blind",
    code: `const crypto = require('node:crypto');
const hashFn = crypto.createHash;
const digest = hashFn('md5').update(x).digest('hex');`,
    expected: [{ rule: "weak-hash", line: 3 }],
    why: "函数引用赋值后调用"
  },
  {
    id: "B03",
    group: "blind",
    code: "const apiKey = ['sk-live', '9f3a2b7c4d5e6f70'].join('');",
    expected: [{ rule: "hardcoded-secret", line: 1 }],
    why: "密钥由数组拼接，单个字面量不含前缀"
  },
  {
    id: "B04",
    group: "blind",
    code: "const key = 'my-app-encryption-key';",
    expected: [{ rule: "hardcoded-secret", line: 1 }],
    why: "变量名 key 不在密钥名单内"
  },
  {
    id: "B05",
    group: "blind",
    code: `const userRecord = {
  name: name,
  passwordHash: crypto.createHash('sha256').update(pw).digest('hex')
};`,
    expected: [{ rule: "password-hash-kdf", line: 3 }],
    why: "口令哈希写在对象字面量属性里，取不到赋值变量名"
  },
  {
    id: "B06",
    group: "blind",
    code: `const iv = Buffer.from('0000000000000000');
const c = crypto.createCipheriv('aes-256-gcm', key, iv);`,
    expected: [{ rule: "static-iv", line: 2 }],
    why: "固定 IV 由 Buffer.from 构造"
  },
  {
    id: "B07",
    group: "blind",
    code: `const iv = Buffer.alloc(16);
const c = crypto.createCipheriv('aes-256-gcm', key, iv);`,
    expected: [{ rule: "static-iv", line: 2 }],
    why: "全零 IV 由 Buffer.alloc 构造"
  },
  {
    id: "B08",
    group: "blind",
    code: `const a = 'none';
const ok = jwt.verify(token, key, { algorithms: [a] });`,
    expected: [{ rule: "jwt-none-alg", line: 2 }],
    why: "白名单里的 none 来自变量"
  },
  {
    id: "B09",
    group: "blind",
    code: `const verify = false;
const req = https.request({ rejectUnauthorized: verify });`,
    expected: [{ rule: "tls-skip-verify", line: 2 }],
    why: "rejectUnauthorized 的值来自变量"
  },
  {
    id: "B10",
    group: "blind",
    code: `const iterations = 1000;
const dk = crypto.pbkdf2Sync(pw, salt, iterations, 32, 'sha256');`,
    expected: [{ rule: "weak-pbkdf2", line: 2 }],
    why: "迭代次数来自变量"
  },
  {
    id: "B11",
    group: "blind",
    code: `const salt = 'fixed-salt';
const dk = crypto.pbkdf2Sync(pw, salt, 200000, 32, 'sha256');`,
    expected: [{ rule: "hardcoded-salt", line: 2 }, { rule: "hardcoded-secret", line: 1 }],
    why: "盐来自变量：hardcoded-salt 漏报，但同文件常量会被 hardcoded-secret 捕获"
  },
  {
    id: "B12",
    group: "blind",
    code: "const config = { apiKey: 'abcdef1234567890abcdef' };",
    expected: [{ rule: "hardcoded-secret", line: 1 }],
    why: "对象属性里的硬编码密钥，无前缀且无赋值模式"
  },
  {
    id: "U01",
    group: "undecidable",
    code: `const alg = pickAlgorithm();
const c = crypto.createCipheriv(alg, key, iv);`,
    expected: [],
    why: "算法名来自运行期，无法静态判定"
  },
  {
    id: "U02",
    group: "undecidable",
    code: `const iv = loadIv();
const c = crypto.createCipheriv('aes-256-gcm', key, iv);`,
    expected: [],
    why: "IV 是否固定取决于运行期"
  },
  {
    id: "U03",
    group: "undecidable",
    code: "const h = crypto.createHash(settings.hashAlgo).update(x).digest('hex');",
    expected: [],
    why: "摘要算法来自配置"
  },
  {
    id: "D01",
    group: "disputed",
    code: "const SALT = 'abcdef123456';",
    expected: [{ rule: "hardcoded-secret", line: 1 }],
    why: "硬编码盐确为弱点，但级别应为 medium 而非 critical，且与 hardcoded-salt 职责重叠"
  },
  {
    id: "D02",
    group: "disputed",
    code: `const c = crypto.createCipheriv('aes-256-ctr', key, iv);
const mac = crypto.createHmac('sha256', macKey).update(iv).digest();`,
    expected: [],
    why: "CTR + HMAC 的 encrypt-then-MAC 是合法构造，no-authentication 报出属规则过宽"
  },
  {
    id: "D03",
    group: "disputed",
    code: "const blobId = crypto.createHash('sha1').update(content).digest('hex');",
    expected: [],
    why: "SHA-1 用于内容寻址而非安全用途，可接受但有碰撞风险"
  }
];
