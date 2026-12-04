# pi-key-pool

[English](./README.md) | 简体中文

> 面向 [pi](https://github.com/earendil-works/pi) 的 API Key 池管理器 —— 按 session 绑定、冷却恢复、智能重试与错误分类。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## 为什么需要它

当你手上有多个 API Key，并希望：

- **分摊负载** —— 每个新会话自动使用不同的 Key
- **自动恢复** —— 失败的 Key 进入冷却，到期后自动回来
- **透明重试** —— Key 失败时自动切换到下一个并重试，不需要用户介入
- **停止重试循环** —— 连续 429/quota 错误会停止自动重发，而不是反复发送同一条用户消息
- **易于排查** —— 出问题时能看清到底发生了什么

## 功能

| 功能 | 说明 |
|------|------|
| **按 session 绑定** | 每个 session 绑定唯一 Key —— 并行 session 自动使用不同 Key |
| **冷却恢复** | 失败的 Key 进入定时冷却，到期自动恢复，无需手动 reset |
| **智能重试 + 熔断** | 遇到 quota/capacity 错误 → 切 Key → 自动重发上一条消息；连续 429/quota 错误停止自动重试并显示冷却等待时间 |
| **错误分类** | 3 档：`capacity`（30s）/ `quota`（5min）/ `network`（不切）。每类独立策略 |
| **僵尸会话清理** | 启动时自动清理过期 session 绑定（TTL：1 小时） |
| **自动识别 Provider** | 读取 `keys.json` 的 `provider` 字段，自动配置 `models.json`。不硬编码任何 Provider |
| **调试模式** | 可选把错误日志写入 `.key-state`，在 `/pool-status` 中可见 |
| **零配置起步** | 放好 Key 即可用 |

## 快速开始

```bash
# 安装
pi install npm:pi-key-pool

# 或从 git 安装
pi install git:github.com/ssdiwu/pi-key-pool
```

然后配置你的 Key（见 [配置](#配置)）。

## 配置

### 1. 创建 Key 池

以下示例使用默认 agent 目录。指定 `--agent-dir` 或 `PI_CODING_AGENT_DIR` 后，Pi 从该目录读取 `models.json`，密钥池使用其 `key-pool/` 子目录。可用 `PI_KEY_POOL_DIR` 指向其他池，包括已有池；请用绝对路径或以 `~/` 开头（相对路径在取钥脚本的子进程里会按当时的 `PWD` 解析，可能指向另一目录）。在 Pi 外单独运行取钥脚本时，请设置相同的目录环境变量。

编辑 `~/.pi/agent/key-pool/keys.json`：

```json
{
  "keys": [
    {
      "key": "tp-your-first-key-here",
      "provider": "xiaomi-token-plan-cn",
      "label": "primary"
    },
    {
      "key": "tp-your-second-key-here",
      "provider": "xiaomi-token-plan-cn",
      "label": "backup"
    }
  ]
}
```

> `provider` 字段必须与 pi 的 provider 名一致（例如 `xiaomi-token-plan-cn`、`anthropic`、`openai-codex`）。扩展会自动识别并配置 `models.json`。

### 2. 重载 pi

```
/reload
```

就这些。扩展会：

- 首次加载时自动创建 `~/.pi/agent/key-pool/` 目录
- 自动生成带默认值的 `pool-config.json`
- 自动把 `get-current-key.sh` 部署到运行时目录
- 自动用正确的 provider 与 `!bash` 注入配置 `models.json`

### 3. 验证

```
/pool-status
```

你会看到类似：

```
Key Pool: 2 keys | #1 active | 0 cooling

  #1  tp-cuc...xxxxx... (primary)  — ◀ active
  #2  tp-cuq0...xxxxx... (backup)

Retry: 0/3 | Debug: OFF
Cooldowns: capacity=30s, quota=300s, network=off
```

## Provider 静态配置（归 `auth.json` 管，不是 `keys.json`）

`keys.json` 只负责**「哪个 Provider 用哪些 key 轮换」**——key 字符串、provider 名、label。

**Provider 静态配置**（endpoint / region / cache TTL / proxy / 自定义 header）一律放在 pi 的 `auth.json` 对应 entry 的 `env` 字段里，**不要**放进 `keys.json`，也**不要**写在 shell 环境里。

> 原理（pi 0.79.5+）：`auth.json` 里 api_key entry 的 `env` 会由 pi 主进程读取并通过 `getProviderEnv(provider)` 传给 Provider SDK，参与 HTTP 请求构造（拼 baseUrl、注入 cache header 等）。env 按 **Provider 名**索引，跟 pool 切换哪个 key 字符串完全无关，自动跟随。

### 适用场景

| 场景 | 放哪里 | 示例 env key |
|------|--------|--------------|
| Cloudflare AI Gateway 账户/网关 | `auth.json` | `CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_GATEWAY_ID` |
| Azure OpenAI deployment | `auth.json` | `AZURE_OPENAI_ENDPOINT` |
| Google Vertex region/project | `auth.json` | `GOOGLE_VERTEX_PROJECT`、`GOOGLE_VERTEX_REGION` |
| Amazon Bedrock region | `auth.json` | `AWS_REGION` |
| 缓存保留 / proxy | `auth.json` | 按 Provider SDK 文档 |
| **多 key 轮换 / 冷却 / 自动重试** | `keys.json` | — |

### 示例：双文件分工

```jsonc
// ~/.pi/agent/auth.json — Provider 静态配置（每 Provider 一条 entry）
{
  "cloudflare-ai-gateway": {
    "type": "api_key",
    "key": "placeholder-injected-by-pool",  // 占位，真值由 pool 在运行时注入
    "env": {
      "CLOUDFLARE_ACCOUNT_ID": "acct-abc",
      "CLOUDFLARE_GATEWAY_ID": "gw-xyz"
    }
  }
}
```

```jsonc
// ~/.pi/agent/key-pool/keys.json — pool 池子（只放 key/provider/label）
{
  "keys": [
    { "key": "tp-real-key-1", "provider": "cloudflare-ai-gateway", "label": "primary" },
    { "key": "tp-real-key-2", "provider": "cloudflare-ai-gateway", "label": "backup" }
  ]
}
```

### 为什么 env 不归 keys.json

- keys.json 是 pool 自己的状态文件，env 跟着 pool 走没意义
- env 是 per-Provider 的，pool 切换 key 时 env 应该**恒定跟随** Provider，不该被 pool 干扰
- 让两个文件各管一件事，避免「env 在 keys.json 改了但 pi 没读到」的坑

### 边界：bash 子进程看不到 env

pool 的 `get-current-key.sh` 是被 pi 用 `execSync` 调起的，**不会**继承 `auth.json` 的 env。如果你想根据 auth.json 的 env 做不同分支——做不到，请走 `process.env` 或重新设计。

## 工作原理

```
┌─────────────┐     ┌──────────────────┐     ┌──────────────────┐
│  keys.json  │────▶│ get-current-key  │────▶│   API Request    │
│  (key pool) │     │  .sh (!bash)     │     │  (correct key    │
└─────────────┘     │  reads session   │     │   injected)       │
                   │  + .key-state    │     └──────────────────┘
                   └──────────────────┘              │
                            ▲                         │
                            │                         │
                   ┌────────┴─────────┐             │
                   │  .key-state      │◀────────────┘
                   │  + .current-     │  session_start / turn_end
                   │    session       │
                   └──────────────────┘
```

### 生命周期

```
/new (new session)
  ├─ session_start → generate sessionId → write env (no pre-allocation)
  ├─ write PI_KEY_POOL_SESSION_ID + .current-session fallback
  └─ Next model_select → establish session → provider binding ✅

model_select (user switches model)
  ├─ Read provider from ctx.model.provider
  ├─ If provider in keys.json's managed set → write PI_KEY_POOL_PROVIDER env + assignKeyToProviderSession()
  ├─ If provider NOT managed (e.g. zai/GLM, openai-codex) → clear env, key-pool ignores this provider
  └─ Next request → !bash script reads env → outputs bound key for that provider ✅

Parallel sessions (multi-provider)
  ├─ Session A (xiaomi) → key #1 (xiaomi pool)
  ├─ Session B (zai)    → zai key #1 (zai pool, independent)
  └─ Session C (xiaomi) → key #2 (xiaomi pool) ✅

API error (429/529) on MANAGED provider
  ├─ turn_end → check ctx.model.provider is managed
  ├─ If managed → classify error → mark cooled → reassign within that provider's pool
  ├─ write .key-state (new assignment)
  ├─ first quota/capacity failure → retryLastUserMessage() ✅
  └─ consecutive 429 or all keys cooling → stop auto-retry and show wait time ✅

API error on NON-MANAGED provider (zai/GLM, openai-codex, etc.)
  └─ turn_end → provider not in managed set → return immediately, no key switch, no retry ✅
  (the original error is surfaced to the user untouched)

Session ends (/new, /resume, exit)
  ├─ session_shutdown → releaseProviderSession() for all providers
  └─ Keys become available for other sessions ✅

Cooldown expires
  └─ isCooled() returns false → key becomes eligible again ✅
```

### Provider 白名单（关键行为变更）

Key-pool 现在只管理 `keys.json` 中登记的 provider。每条 key 记录都有 `provider` 字段，被管理的 provider 集合由这些记录推导得出。

| `ctx.model.provider` 中的 Provider | 行为 |
|----------------------------------|------|
| 在 `keys.json` 中登记（例如 `xiaomi-token-plan-cn`） | 完整 key-pool 行为：轮换、冷却、自动重试 |
| 未登记（例如 `zai`、`openai-codex`） | **key-pool 不做任何事** —— 原始错误原样上抛给用户 |

这避免 key-pool 错误接管那些你只有单 Key 的 provider（例如经 `zai` 使用的 GLM）的 429 错误。

### 状态结构（`.key-state`）

```json
{
  "assignments": {
    "xiaomi-token-plan-cn": {
      "session-uuid-1": { "keyIndex": 0, "since": 1234567890 },
      "session-uuid-2": { "keyIndex": 1, "since": 1234567891 }
    },
    "zai": {
      "session-uuid-3": { "keyIndex": 0, "since": 1234567892 }
    }
  },
  "cooled": { "0": { "exhaustedAt": ..., "cooldownMs": 300000, "reason": "quota" } }
}
```

旧的扁平格式 `{ "sessionId": { "keyIndex", "since" } }` 仍可读取（向后兼容），但新写入使用按 provider 分桶的格式。

## 配置项

### `~/.pi/agent/key-pool/pool-config.json`（自动创建）

```json
{
  "cooldownMs": {
    "capacity": 30000,
    "quota": 300000,
    "network": 0
  },
  "maxRetries": 3,
  "assignmentTtlMs": 3600000,
  "debug": false
}
```

| 字段 | 默认值 | 说明 |
|------|--------|------|
| `cooldownMs.capacity` | `30000`（30s） | 过载 / 529 错误 —— 通常是暂时性的 |
| `cooldownMs.quota` | `300000`（5min） | 限流 / 429 错误 —— 标准恢复时间 |
| `cooldownMs.network` | `0`（不冷却） | 网络错误 —— 不该怪罪 Key |
| `maxRetries` | `3` | 放弃前最多连续自动重试次数。设为 `0` 表示切 Key 但不自动重发上一条用户消息 |
| `assignmentTtlMs` | `3600000`（1h） | 过期 session 绑定的 TTL（僵尸清理） |
| `debug` | `false` | 开启错误日志（见下文） |

### `~/.pi/agent/key-pool/keys.json`

```json
{
  "keys": [
    { "key": "sk-or-tp-your-key", "provider": "your-provider", "label": "optional" }
  ]
}
```

| 字段 | 必填 | 说明 |
|------|:----:|------|
| `key` | ✅ | API Key 字符串 |
| `provider` | ✅ | pi provider 名（自动识别，用于配置 models.json） |
| `label` | | 在 `/pool-status` 中的显示名 |

## 命令

| 命令 | 说明 |
|------|------|
| `/pool-status` | 显示池健康状况、活动 session、冷却状态与最近的调试日志 |
| `/pool-reset` | 清除全部冷却标记与调试日志 |
| `/pool-clean` | 清理过期 session 绑定（僵尸清理） |

### 输出示例（调试模式开启）

```
Key Pool: 3 keys | 2 sessions | 1 cooling

Current session: a7f52d8d... → key #2 (backup)

  #1  tp-cuc...xxxxx... (primary)  — sessions: 73be6226...  — ❄️ quota ~3m
  #2  tp-cuq0...xxxxx... (backup)  — sessions: a7f52d8d...
  #3  tp-cwzl...xxxxx... (test)    — ✅ quota (recovered)

Retry: 0/3 | Debug: ON
Cooldowns: capacity=30s, quota=300s, network=off
Assignment TTL: 60min

--- Debug Log ---
  [14:32:01] #1 (73be6226...) [quota] switch→#2: status_code: 429 rate limit exceeded
  [14:35:22] #2 (a7f52d8d...) [capacity] switch→#3: engine overloaded
```

## 错误分类

| 类型 | 匹配模式 | 冷却 | 动作 |
|------|----------|------|------|
| **capacity** | `overloaded`、`capacity`、`529` | 30s | 切换 + 重试 |
| **quota** | `429`、`rate limit`、`too many requests` | 5min | 切换 + 重试一次；连续 quota 错误停止自动重试 |
| **network** | `connection reset`、`timeout`、`fetch failed` | 0（不冷却） | 不切换 |
| **unknown** | 其他一切 | 0 | 忽略 |

每类有独立的冷却与行为。网络错误永不触发切 Key —— 它们通常只是临时的基础设施问题。

## 目录结构

```
📦 pi-key-pool/                    # npm 包（git 仓库）
├── package.json                   # pi.extensions → "./extensions/index.ts"
├── extensions/
│   ├── index.ts                   # 扩展代码
│   └── README.md                  # 扩展目录职责说明
├── get-current-key.sh             # 动态 apiKey 脚本（运行时部署）
├── keys.example.json              # Key 池模板
├── pool-config.example.json       # 配置模板
├── tests/                         # 集成与单元测试
├── CHANGELOG.md                   # 版本历史（英文）
├── README.md                      # 英文说明（本文件的英文版）
├── README-zh.md                   # 中文说明（本文）
├── .npmignore                     # 排除运行时数据与文档，不进 npm 包
└── doc/                           # 文档入口与历史材料（不发包）

📂 ~/.pi/agent/key-pool/           # 运行时（自动创建）
├── keys.json                     # 你的真实 Key
├── pool-config.json              # 你的配置（可选）
├── .key-state                    # 运行时状态（assignments + cooldowns）
├── .key-state.lock/              # 跨进程状态锁（临时）
├── .current-session              # shell 脚本用的 session ID 回退值
└── get-current-key.sh            # 部署后的脚本
```

## 设计决策

### 为什么不直接改 auth.json？

pi 在扩展初始化**之前**就加载了 `auth.json`。从扩展里写 auth.json 已经太晚 —— 当前会话仍会用旧 Key。

因此我们在 `models.json` 的 `apiKey` 字段使用 `!bash get-current-key.sh`。它在**每次 API 请求**时执行，读取最新的 `.key-state` 以及 `PI_KEY_POOL_SESSION_ID`（以 `.current-session` 作回退），输出正确的 Key。没有时序问题。

### 为什么 keys.json 没有 `env` 字段？

Provider 静态配置（endpoint / region / cache TTL / proxy / 自定义 header）归 `auth.json` 的 `env` 字段管，**不归 keys.json 管**。三个原因：

1. **接缝不同**：pi 的 auth.json 是按 Provider 名索引（每 Provider 一条 entry），pool 的 keys.json 是同 Provider 多 key 池子。两边关注点不同，硬合并只会让一边退化。
2. **env 是 per-Provider 的**（pi 0.79.5+ `getProviderEnv(provider)` 按 provider 名取），pool 切换 key 字符串时 env 应恒定跟随 Provider，不该被 pool 干扰。
3. **bash 子进程拿不到**：pool 的 `!bash` 是被 `execSync` 调起的，看不到 auth.json 的 env；即使在 keys.json 里加 env 字段也传不到 SDK，反而误导用户。

分工：`keys.json` 管 key 字符串 + provider + label，`auth.json` 管 Provider 静态配置。详见上文「Provider 静态配置」一节。

### 为什么按 session 绑定而不是轮转？

早期设计在 `/new` 时轮转 —— 但这有个致命缺陷：并行会话可能因为共享状态文件的竞态而拿到同一个 Key。

按 session 绑定解决了这一点：

- **每个 session 独占一个 Key** —— 没有竞态
- **并行 session 保证拿到不同 Key** —— 真正分摊负载
- **会话结束即清理** —— session 结束后 Key 立即释放
- **僵尸清理** —— 过期绑定在 TTL（1 小时）后自动失效

### 为什么用 shell 脚本而不是纯 TypeScript？

pi 的 `models.json` 支持 `!bash <command>` 做动态 apiKey 解析。这是运行时注入 Key 的官方机制。脚本由扩展自动部署，读取分配状态，处理冷却回退，输出选中的 Key。

## 与其他方案对比

| 特性 | **pi-key-pool** | [pi-multi-pass](https://github.com/hjanuschka/pi-multi-pass) | [pi-high-availability](https://github.com/burggraf/pi-high-availability) |
|------|:---:|:---:|:---:|
| Session 绑定 | ✅ 独占 | ❌ | ❌ |
| 并行 session | ✅ 保证不同 Key | ❌ | ❌ |
| 冷却恢复 | ✅ 按时长 | ✅ 固定 5min | ✅ 可配置 |
| 自动重试 | ✅ 透明 | ✅ | ✅ |
| 错误分类 | ✅ 3 档 | ❌ 统一 | ✅ 3 档 |
| 自动识别 Provider | ✅ 来自 keys.json | ❌ 手动 | ❌ 手动 |
| 僵尸清理 | ✅ 基于 TTL | ❌ | ❌ |
| 调试日志 | ✅ 可选 | ❌ | ❌ |
| 体积 | **~600 行** | ~17K 行 | ~400 行 |
| OAuth 支持 | ❌ 仅 API Key | ✅ 完整生命周期 | ✅ 两者都支持 |
| TUI 面板 | ❌ 仅命令 | ✅ 完整 TUI | ✅ 折叠式 UI |

## 本地开发

```bash
# 克隆
git clone https://github.com/ssdiwu/pi-key-pool.git
cd pi-key-pool

# 本地安装（用于测试）
pi install .

# 临时加载测试（不自动加载）
pi -e extensions/index.ts --print "hello" --no-session --provider <your-provider>

# 在 pi 内查看池状态
/pool-status
```

## 测试

仓库自带集成 + 单元测试，覆盖 9 个 GWT 场景。

```bash
# 集成测试：bash 脚本逻辑（需要 python3 + node）
bash tests/scenarios.bash.sh

# 单元测试：核心 provider 分桶与选择逻辑（需要 bun）
bun tests/logic.test.ts
```

测试在 `$PI_KEY_POOL_TEST_DIR`（默认 `/tmp/key-pool-test`）下使用临时 `keys.json` / `.key-state`，绝不会碰你真实的 `~/.pi/agent/key-pool`。

本仓库**没有统一的 `npm test` script** —— 上面两条命令就是现有的验证入口，不要报告并未运行过的 npm 测试状态。

## 文档与核心契约入口

| 入口 | 回答什么问题 |
|------|-------------|
| [`AGENTS.md`](./AGENTS.md) | Agent 边界：Key 安全、单一真相状态模型、验证入口、文档与 Git 规则 |
| [`extensions/README.md`](./extensions/README.md) | 扩展目录职责与 `~/.pi/agent/key-pool/` 下的运行时文件 |
| [`doc/README.md`](./doc/README.md) | 文档导航：现行正文、决策、证据与历史 |
| [`doc/references/`](./doc/references/) | 来源、验证与历史材料 —— 不是现行权威 |
| [`CHANGELOG.md`](./CHANGELOG.md) | 已发布版本历史（英文） |

契约关键行为（配置 schema、错误分类、状态迁移、命令）留在本 README 与实现中；安全边界留在 `AGENTS.md`。

## 贡献

欢迎提交 PR 与 issue。

- 本 README 有两个语言版本：[`README.md`](./README.md)（英文）与 [`README-zh.md`](./README-zh.md)（中文）。改动请在同一次提交里更新两份，语义必须保持同步。
- 贡献与协作规则见 [`AGENTS.md`](./AGENTS.md) 与 [`doc/README.md`](./doc/README.md)。
- 日常 changelog 在本仓用中文写入 [`CHANGELOG-zh.md`](./CHANGELOG-zh.md)；英文 [`CHANGELOG.md`](./CHANGELOG.md) 在发布时按版本同步更新，且只记录用户可感知的事实。两份 changelog 与两版 README 都随 npm 包发布。
- 未获维护者明确批准，不执行 commit、push、tag 或 `npm publish`。

## 许可证

[MIT](LICENSE)
