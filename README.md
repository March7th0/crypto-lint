# crypto-lint

零依赖的 JavaScript / TypeScript 密码学误用静态检查器。面向前端与 Node.js 开发者，扫描代码里最常见的密码学 API 误用：ECB 模式、硬编码密钥、弱哈希用于口令、非 AEAD 加密、`Math.random()` 生成令牌、JWT `alg=none`、算法混淆、关闭 TLS 证书校验等。

- 16 条规则，每条都配正反例测试
- 零运行时依赖，`node src/cli.js .` 直接跑
- 支持 `.js / .ts / .jsx / .tsx / .html / .vue / .svelte`，HTML 会抽出内联脚本再扫
- 文本与 `--json` 两种输出，退出码可直接接 CI
- 附带 75 个用例的标注评测集，可复算精确率 / 召回率 / F2（见下文「标注评测」）
- 本仓库初版代码、规则与标注集由 AI 编程代理（MiniMax Code）生成；后续独立审计、文档口径收紧与包/仓库元信息整理由 Antigravity（Gemini Neon）完成；选题方向、判定口径与发布由人类研究者确定

## 30 秒看懂：它是什么、不是什么、有什么用

- **它是什么**：一个**零依赖、拿来即跑的 JS/TS 密码学“低级错误”扫描器**。不用装任何包，一行命令 `node src/cli.js .` 就能扫出硬编码密钥、ECB 模式、用 `Math.random()` 生成令牌、关掉 TLS 证书校验等 16 类常见踩坑。
- **它不是什么**：它**不是**专业安全审计或 Semgrep/CodeQL 替代品——纯静态正则/规则匹配，只抓显而易见的 API 误用，难免有漏报和误报。
- **它有什么用**：适合前端 / Node.js 项目接在本地或 CI 里做**第一道低成本防线**，也附带 75 条标注评测集方便衡量每条规则的精确率与召回率。

## 快速开始

````bash
git clone https://github.com/March7th0/crypto-lint.git
cd crypto-lint

# 扫描当前目录
node src/cli.js .

# 只看高危及以上
node src/cli.js . --min-level=high

# 只看某一条规则
node src/cli.js . --rule=hardcoded-secret

# JSON 输出（便于接 CI / 其它工具）
node src/cli.js . --json

# 重跑标注评测，写出 benchmark/results.md 与 results.json
npm run bench
````

退出码：存在达到 `--min-level` 的问题时为 1，否则为 0，可直接用于流水线卡点。

## 规则清单

| 规则 ID | 级别 | 触发条件 | 建议 |
| --- | --- | --- | --- |
| `weak-hash` | high | `createHash/createHmac` 使用 MD5 / SHA-1 / MD4 | 改用 SHA-256 及以上 |
| `password-hash-kdf` | medium | 口令使用 SHA-256 等快速哈希 | 改用 argon2id / bcrypt / scrypt / PBKDF2 |
| `ecb-mode` | high | `createCipheriv` 使用 ECB 模式 | 改用 GCM / ChaCha20-Poly1305 |
| `static-iv` | high | IV 为硬编码常量 | 每次加密生成随机 IV 并随密文存储 |
| `no-authentication` | medium | 使用非 AEAD 算法（无完整性保护） | 改用 AEAD 并校验认证标签 |
| `random-for-secret` | high | 用 `Math.random()` 生成密钥/令牌/IV | 改用 `crypto.randomBytes` |
| `math-random-token` | high | `Math.random().toString(36)` 生成标识 | 改用 `crypto.randomUUID()` |
| `hardcoded-secret` | critical | 疑似硬编码密钥/凭据，或字符串含真实密钥前缀 | 改用环境变量 / 密钥管理服务，并轮换已泄露密钥 |
| `weak-pbkdf2` | high | PBKDF2 迭代次数过低或摘要过弱 | 迭代 >= 100000，摘要用 sha-256+ |
| `hardcoded-salt` | medium | PBKDF2 盐为硬编码常量 | 每个用户随机生成盐并随哈希存储 |
| `jwt-none-alg` | critical | JWT `alg: 'none'` | 固定允许的算法列表，拒绝 none |
| `jwt-alg-confusion` | high | 公钥环境下用 HS* 验签 | 显式限定算法列表 |
| `legacy-cipher` | high | 使用 DES / 3DES / RC4 / Blowfish 等 | 改用 AES-256 或 ChaCha20-Poly1305 |
| `plaintext-credential-compare` | medium | 直接 `==` 比较口令/令牌 | 先哈希，再用 `timingSafeEqual` 比较 |
| `missing-iv-decipher` | high | `createDecipheriv` 缺少 IV | 显式传入并校验 IV 与认证标签 |
| `tls-skip-verify` | critical | `rejectUnauthorized: false` 或 `NODE_TLS_REJECT_UNAUTHORIZED=0` | 保持证书校验开启，必要时配置受信任 CA |

## 标注评测

### 口径

`benchmark/cases.js` 里是 75 个手写用例，每个用例是一段独立源码加一份人工标注（应当报告的规则集合，带行号）。匹配单位是「一处应当报告的问题」：

- **严格命中**：规则一致且行号一致
- **仅规则命中**：规则一致但行号不一致（计入定位偏差）
- **漏报 FN**：标注里有、工具没报
- **多报 FP**：工具报了、标注里没有对应条目（含同一问题重复报告）

指标按 micro 汇总；F2 按召回率加权（β=2），对应「尽量多报真实问题、同时控制误报」的取舍。

用例分五组，只有前两组计入主指标：

| 分组 | 用例数 | 含义 | 计入主指标 |
| --- | --- | --- | --- |
| positive | 32 | 工具声明覆盖范围内的真实误用 | 是 |
| negative | 25 | 安全写法，期望零报告 | 是 |
| blind | 12 | 真实误用，但落在词法级工具的设计盲区 | 否（单列，并入理想口径） |
| undecidable | 3 | 安全性取决于运行期取值 | 否 |
| disputed | 3 | 规则触发与安全判断存在分歧 | 否 |

### 结果（v0.2.0）

| 口径 | 用例数 | TP | FP | FN | 精确率 | 召回率 | F1 | F2 | 定位一致率 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 主指标（positive + negative） | 57 | 38 | 4 | 0 | 90.5% | 100.0% | 0.9500 | 0.9794 | 100.0% |
| 理想口径（主指标 + blind） | 69 | 39 | 4 | 12 | 90.7% | 76.5% | 0.8298 | 0.7895 | 100.0% |
| 盲区组（blind） | 12 | 1 | 0 | 12 | 100.0% | 7.7% | 0.1429 | 0.0943 | 100.0% |

用例级：主指标下 32 个应报用例全部检出（100%）；25 个应零报用例里 21 个干净（84.0%）。

### 这组数字怎么读

**主指标的「召回 100%」不能当作独立验证。** 标注是按各条规则自己声明的触发条件写的，这个数字只说明实现与文档一致。真正有信息量的独立信号是另外三条：

1. **负例干净率 84.0%**：25 个安全写法里有 4 个被误报（见下文「未修的误报」）。
2. **盲区组召回 7.7%**：12 个真实误用只检出 1 个（那一例还是被另一条规则顺带捕获）。这是词法级方案的硬上限。
3. **v0.1.0 的 3 处重复报告**：同一处问题被报两次，评审时是纯噪声。

### v0.1.0 → v0.2.0 修了什么

| 问题 | 原因 | 修复 |
| --- | --- | --- |
| `const apiKey = 'sk-live-...'` 被 `hardcoded-secret` 报两次 | 赋值模式与「字符串含真实密钥前缀」两条路径各报一次 | 记录已报告的字符串 token，前缀路径跳过 |
| `const token = Math.random().toString(36)` 被 `random-for-secret` 与 `math-random-token` 各报一次 | `math-random-token` 的去重条件从 `toString` 一侧取赋值变量名，中间夹着 `Math.random()` 的括号，取不到名字，去重失效 | 改为从 `Math.random()` 那一侧取变量名 |

修复后主指标 FP 从 7 降到 4，精确率 84.4% → 90.5%，F2 0.9645 → 0.9794，其余指标不变。

要复现修复前的数字：`benchmark/` 是 v0.2.0 才加进来的，v0.1.0（`ef299c8`）里没有，所以不能直接 `git checkout ef299c8` 跑评测。正确做法是把 v0.1.0 的规则覆盖回来再重跑：

````bash
git show ef299c8:src/rules.js > src/rules.js
node benchmark/evaluate.js   # 应得到 FP=7、精确率 84.4%、F2 0.9645
git checkout src/rules.js   # 恢复 v0.2.0
````

### 未修的误报（4 处）

| 用例 | 代码 | 误报规则 | 为什么没修 |
| --- | --- | --- | --- |
| N21 | `if (tokenCount === maxTokens)` | `plaintext-credential-compare` | 规则按名字里的 `token` 判定；收紧名单容易误伤真实的令牌比较 |
| N22 | `const tokenEndpoint = 'https://api.internal/auth/token'` | `hardcoded-secret` | 同上，名字含 `token` 且值够长 |
| N23 | `const passwordHint = '请输入至少 8 位字符'` | `hardcoded-secret` | 同上，名字含 `pass` |
| N24 | `const keyframe = Math.random()` | `random-for-secret` | 名字含 `key`；若改成词边界匹配会漏掉 `password`、`apikey` 这类真实密钥名 |

这四处的共同点是**只靠变量名判断**，没有语义信息。要根治需要引入数据流或类型信息，超出本工具「零依赖词法匹配」的定位，因此只记录、不改。

### 盲区清单（12 类）

这些是真实误用，但词法级方案拿不到必要信息：

| 用例 | 形态 | 为什么查不到 |
| --- | --- | --- |
| B01 | `const { createHash: h } = require('crypto')` 后调用 `h('md5')` | 调用名被重命名 |
| B02 | `const hashFn = crypto.createHash` 后调用 `hashFn('md5')` | 函数引用赋值 |
| B03 | `['sk-live', '9f3a...'].join('')` | 拼接后才是密钥，单个字面量无前缀 |
| B04 | `const key = 'my-app-encryption-key'` | 变量名不在密钥名单内 |
| B05 | 对象字面量属性里的 `passwordHash: createHash('sha256')` | 取不到赋值变量名 |
| B06 | `Buffer.from('0000000000000000')` 作 IV | 只解析直接字面量与同文件字符串常量 |
| B07 | `Buffer.alloc(16)` 作 IV | 同上 |
| B08 | `algorithms: [a]`，`a = 'none'` | 白名单里的值来自变量 |
| B09 | `rejectUnauthorized: verify`，`verify = false` | 值来自变量 |
| B10 | `pbkdf2Sync(pw, salt, iterations, ...)`，`iterations = 1000` | 迭代次数来自变量 |
| B11 | `pbkdf2Sync(pw, salt, ...)`，`salt = 'fixed-salt'` | `hardcoded-salt` 漏报，但被 `hardcoded-secret` 顺带捕获（部分命中） |
| B12 | `{ apiKey: 'abcdef1234567890abcdef' }` | 对象属性 + 无前缀 |

### 指标取舍说明

作为轻量级词法自查工具，本评测集选用 F2（按召回率加权，β=2），目的是在初筛阶段尽量不错过显式误用；同时坚持把**负例误报（4 处）**与**词法盲区（12 类，召回 7.7%）**单独摊开报告，避免只展示主指标的「100% 召回率」造成误导。本工具不替代 AST / 数据流静态分析（如 Semgrep、CodeQL）或完整仓库级安全审计。

## 设计取舍与已知限制

- 只做**词法级模式匹配**，不构建完整 AST。好处是零依赖、启动快、对任何框架都通用；代价是存在漏报：跨文件数据流、包装函数、动态构造的算法名查不到。上面的盲区清单给出了 12 类具体形态与量化后的召回（7.7%）。
- `static-iv` 规则会解析同文件内 `const X = '字面量'` 这类简单常量绑定；更复杂的别名解析不做。
- 模板字符串与正则字面量内部不做解析，因此其中的字符串不参与匹配。
- 变量名启发式（`token` / `key` / `pass` 等）会带来误报，见「未修的误报」。
- 这是**自查工具**，不是安全审计结论，也不构成任何合规意见。

## 测试

````bash
npm test
````

共 46 个测试全部通过：32 个规则正反例、8 个扫描器 / CLI 集成测试、6 个标注集自检（用例 id 唯一、引用的规则 id 存在、分组合法、指标落在 [0,1]、不可判定与争议用例不计入主指标）。

## 授权与免责

本工具仅用于检查**你自己拥有或已获授权**的代码。不用于、也不支持对第三方系统做扫描、探测或攻击。使用者需自行确保行为符合当地法律与相关服务条款。

## License

MIT，见 `LICENSE`。
