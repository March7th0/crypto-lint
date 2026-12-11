# crypto-lint

零依赖的 JavaScript / TypeScript 密码学误用静态检查器。面向前端与 Node.js 开发者，扫描代码里最常见的密码学 API 误用：ECB 模式、硬编码密钥、弱哈希用于口令、非 AEAD 加密、`Math.random()` 生成令牌、JWT `alg=none`、算法混淆、关闭 TLS 证书校验等。

- 16 条规则，每条都配正反例测试
- 零运行时依赖，`node src/cli.js .` 直接跑
- 支持 `.js / .ts / .jsx / .tsx / .html / .vue / .svelte`，HTML 会抽出内联脚本再扫
- 文本与 `--json` 两种输出，退出码可直接接 CI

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

## 设计取舍与已知限制

- 只做**词法级模式匹配**，不构建完整 AST。好处是零依赖、启动快、对任何框架都通用；代价是存在漏报：跨文件数据流、包装函数、动态构造的算法名查不到。
- `static-iv` 规则会解析同文件内 `const X = '字面量'` 这类简单常量绑定；更复杂的别名解析不做。
- 模板字符串与正则字面量内部不做解析，因此其中的字符串不参与匹配。
- 这是**自查工具**，不是安全审计结论，也不构成任何合规意见。

## 测试

````bash
npm test
````

测试覆盖每条规则的正反例（32 个用例），另外覆盖样例目录全规则命中、安全样例零 critical、HTML 内联脚本扫描与行号对齐、min-level / rule 过滤、CLI 文本与 JSON 输出、CLI 退出码。

## 授权与免责

本工具仅用于检查**你自己拥有或已获授权**的代码。不用于、也不支持对第三方系统做扫描、探测或攻击。使用者需自行确保行为符合当地法律与相关服务条款。

## License

MIT，见 `LICENSE`。
