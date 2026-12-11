# crypto-lint 标注评测结果

由 `node benchmark/evaluate.js` 生成，标注集见 `benchmark/cases.js`，匹配口径见 `benchmark/metrics.js`。

## 1. 用例构成

| 分组 | 用例数 | 是否计入主指标 |
| --- | --- | --- |
| positive（工具声明覆盖范围内的真实误用） | 32 | 是 |
| negative（安全写法，期望零报告） | 25 | 是 |
| blind（真实误用，但落在词法级工具的设计盲区） | 12 | 否（单列，并入理想口径） |
| undecidable（安全性取决于运行期取值） | 3 | 否 |
| disputed（规则触发与安全判断存在分歧） | 3 | 否 |

## 2. 规则级指标

| 口径 | 用例数 | TP | FP | FN | 精确率 | 召回率 | F1 | F2 | 定位一致率 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 主指标（positive + negative） | 57 | 38 | 4 | 0 | 90.5% | 100.0% | 0.9500 | 0.9794 | 100.0% |
| 理想口径（主指标 + blind） | 69 | 39 | 4 | 12 | 90.7% | 76.5% | 0.8298 | 0.7895 | 100.0% |
| 盲区组（blind） | 12 | 1 | 0 | 12 | 100.0% | 7.7% | 0.1429 | 0.0943 | 100.0% |

- TP 含「严格命中」与「仅规则命中」；定位一致率 = 严格命中 / TP。
- F2 按召回率加权（β=2），对应「尽量多报真实问题、同时控制误报」的取舍。

## 3. 用例级指标

| 口径 | 应报用例 | 检出 | 检出率 | 应零报用例 | 零报 | 干净率 |
| --- | --- | --- | --- | --- | --- | --- |
| 主指标 | 32 | 32 | 100.0% | 25 | 21 | 84.0% |
| 理想口径 | 44 | 33 | 75.0% | 25 | 21 | 84.0% |
| 盲区组 | 12 | 1 | 8.3% | 0 | 0 | - |

## 4. 逐规则指标（主指标口径）

| 规则 | TP | FP | FN | 精确率 | 召回率 | F2 |
| --- | --- | --- | --- | --- | --- | --- |
| weak-hash | 7 | 0 | 0 | 100.0% | 100.0% | 1.0000 |
| password-hash-kdf | 2 | 0 | 0 | 100.0% | 100.0% | 1.0000 |
| ecb-mode | 3 | 0 | 0 | 100.0% | 100.0% | 1.0000 |
| static-iv | 3 | 0 | 0 | 100.0% | 100.0% | 1.0000 |
| no-authentication | 4 | 0 | 0 | 100.0% | 100.0% | 1.0000 |
| random-for-secret | 3 | 1 | 0 | 75.0% | 100.0% | 0.9375 |
| math-random-token | 1 | 0 | 0 | 100.0% | 100.0% | 1.0000 |
| hardcoded-secret | 3 | 2 | 0 | 60.0% | 100.0% | 0.8824 |
| weak-pbkdf2 | 2 | 0 | 0 | 100.0% | 100.0% | 1.0000 |
| hardcoded-salt | 1 | 0 | 0 | 100.0% | 100.0% | 1.0000 |
| jwt-none-alg | 2 | 0 | 0 | 100.0% | 100.0% | 1.0000 |
| jwt-alg-confusion | 1 | 0 | 0 | 100.0% | 100.0% | 1.0000 |
| legacy-cipher | 2 | 0 | 0 | 100.0% | 100.0% | 1.0000 |
| plaintext-credential-compare | 1 | 1 | 0 | 50.0% | 100.0% | 0.8333 |
| missing-iv-decipher | 1 | 0 | 0 | 100.0% | 100.0% | 1.0000 |
| tls-skip-verify | 2 | 0 | 0 | 100.0% | 100.0% | 1.0000 |

## 5. 差异清单

### N21（negative）

- 标注：零报告
- 实际：plaintext-credential-compare@1
- 多报：plaintext-credential-compare@1
- 说明：比较的是计数而非凭据，名称里含 token 属误报风险

```js
if (tokenCount === maxTokens) {
  return false;
}
```

### N22（negative）

- 标注：零报告
- 实际：hardcoded-secret@1
- 多报：hardcoded-secret@1
- 说明：URL 里的 token 字样不是密钥

```js
const tokenEndpoint = 'https://api.internal/auth/token';
```

### N23（negative）

- 标注：零报告
- 实际：hardcoded-secret@1
- 多报：hardcoded-secret@1
- 说明：提示文案不是口令

```js
const passwordHint = '请输入至少 8 位字符';
```

### N24（negative）

- 标注：零报告
- 实际：random-for-secret@1
- 多报：random-for-secret@1
- 说明：动画关键帧与密钥无关

```js
const keyframe = Math.random();
```

### B01（blind）

- 标注：weak-hash@2
- 实际：零报告
- 漏报：weak-hash@2
- 说明：解构重命名后调用名不再是 createHash

```js
const { createHash: h } = require('node:crypto');
const digest = h('md5').update(x).digest('hex');
```

### B02（blind）

- 标注：weak-hash@3
- 实际：零报告
- 漏报：weak-hash@3
- 说明：函数引用赋值后调用

```js
const crypto = require('node:crypto');
const hashFn = crypto.createHash;
const digest = hashFn('md5').update(x).digest('hex');
```

### B03（blind）

- 标注：hardcoded-secret@1
- 实际：零报告
- 漏报：hardcoded-secret@1
- 说明：密钥由数组拼接，单个字面量不含前缀

```js
const apiKey = ['sk-live', '9f3a2b7c4d5e6f70'].join('');
```

### B04（blind）

- 标注：hardcoded-secret@1
- 实际：零报告
- 漏报：hardcoded-secret@1
- 说明：变量名 key 不在密钥名单内

```js
const key = 'my-app-encryption-key';
```

### B05（blind）

- 标注：password-hash-kdf@3
- 实际：零报告
- 漏报：password-hash-kdf@3
- 说明：口令哈希写在对象字面量属性里，取不到赋值变量名

```js
const userRecord = {
  name: name,
  passwordHash: crypto.createHash('sha256').update(pw).digest('hex')
};
```

### B06（blind）

- 标注：static-iv@2
- 实际：零报告
- 漏报：static-iv@2
- 说明：固定 IV 由 Buffer.from 构造

```js
const iv = Buffer.from('0000000000000000');
const c = crypto.createCipheriv('aes-256-gcm', key, iv);
```

### B07（blind）

- 标注：static-iv@2
- 实际：零报告
- 漏报：static-iv@2
- 说明：全零 IV 由 Buffer.alloc 构造

```js
const iv = Buffer.alloc(16);
const c = crypto.createCipheriv('aes-256-gcm', key, iv);
```

### B08（blind）

- 标注：jwt-none-alg@2
- 实际：零报告
- 漏报：jwt-none-alg@2
- 说明：白名单里的 none 来自变量

```js
const a = 'none';
const ok = jwt.verify(token, key, { algorithms: [a] });
```

### B09（blind）

- 标注：tls-skip-verify@2
- 实际：零报告
- 漏报：tls-skip-verify@2
- 说明：rejectUnauthorized 的值来自变量

```js
const verify = false;
const req = https.request({ rejectUnauthorized: verify });
```

### B10（blind）

- 标注：weak-pbkdf2@2
- 实际：零报告
- 漏报：weak-pbkdf2@2
- 说明：迭代次数来自变量

```js
const iterations = 1000;
const dk = crypto.pbkdf2Sync(pw, salt, iterations, 32, 'sha256');
```

### B11（blind）

- 标注：hardcoded-salt@2、hardcoded-secret@1
- 实际：hardcoded-secret@1
- 漏报：hardcoded-salt@2
- 说明：盐来自变量：hardcoded-salt 漏报，但同文件常量会被 hardcoded-secret 捕获

```js
const salt = 'fixed-salt';
const dk = crypto.pbkdf2Sync(pw, salt, 200000, 32, 'sha256');
```

### B12（blind）

- 标注：hardcoded-secret@1
- 实际：零报告
- 漏报：hardcoded-secret@1
- 说明：对象属性里的硬编码密钥，无前缀且无赋值模式

```js
const config = { apiKey: 'abcdef1234567890abcdef' };
```

## 6. 不计入指标的用例

- U01（undecidable）：算法名来自运行期，无法静态判定；工具实际报告：零报告
- U02（undecidable）：IV 是否固定取决于运行期；工具实际报告：零报告
- U03（undecidable）：摘要算法来自配置；工具实际报告：零报告
- D01（disputed）：硬编码盐确为弱点，但级别应为 medium 而非 critical，且与 hardcoded-salt 职责重叠；工具实际报告：hardcoded-secret@1
- D02（disputed）：CTR + HMAC 的 encrypt-then-MAC 是合法构造，no-authentication 报出属规则过宽；工具实际报告：no-authentication@1
- D03（disputed）：SHA-1 用于内容寻址而非安全用途，可接受但有碰撞风险；工具实际报告：weak-hash@1

