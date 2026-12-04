# 变更日志

本项目遵循 [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) 的基本格式。带 tag 的发布以 Git tag 为版本号；已发布版本由发布负责人负责维护英文 `CHANGELOG.md`，本文件是对应版本的中文镜像。两份日志只记录用户可感知事实，日常用中文记录，准备发布（release）时按版本同步到英文，并都随 npm 包发布。

新发布使用 `## [x.y.z] - YYYY-MM-DD` 格式的标题；条目可唯一对应 GitHub issue 时，在末尾附 `(#xx)`。历史条目保留原有标题格式。

## [0.4.0] - 2026-12-04

- 密钥池和取钥脚本跟随 Pi 的 agent 目录。目录在每次读写时按当前 agent 目录解析，因此带 `--agent-dir` 启动、或在会话中途切换目录都能生效（此前在加载扩展时缓存，带 `--agent-dir` 会退回 `~/.pi/agent`）。可用 `PI_KEY_POOL_DIR` 单独指定池目录，支持 `~/` 前缀，相对路径请避免使用（取钥脚本在子进程中按当时的 `PWD` 解析）；取钥脚本只在确实需要时要求 `HOME`，已显式给出绝对目录时可在无 `HOME` 环境运行。模型配置仍使用当前 agent 的 `models.json`。

## [0.3.3] - 2026-11-25

### Changed

- 面向 Pi 1.6.0 用户，安装包随附中英文使用说明与版本记录。

## [0.3.2] - 2026-06-02

### Fixed
- **切换 key 的状态不再注入 LLM 上下文**：旧的 `turn_end` 错误处理器用 `pi.sendMessage({ customType: "key-pool", content: "⚠️ #1 [quota]..." })` 推送切 key 状态。pi-coding-agent 的 `sendCustomMessage` 实现会把 custom_message 推入 `agent.state.messages`，AI 下一轮可能看到“key-pool: switched key #1 → #2”这类消息，误以为用户想切换模型。现在改为只在 UI 显示 `ctx.ui.notify(...)` 通知，永不进入 LLM 上下文。

### Added
- **回归测试** `tests/no-leak-to-llm.test.ts`：静态断言 `pi.sendMessage` 调用次数必须为 0，且 `pi.sendUserMessage` 传递的是原始用户内容。

## [0.3.1] - 2026-06-02

### Fixed
- **同步仓库根目录的 `get-current-key.sh`**：0.3.0 漏掉了仓库根目录的独立脚本（它不是从 `extensions/index.ts` 的 `GET_CURRENT_KEY_SCRIPT` 字符串部署的）。以后修改 `GET_CURRENT_KEY_SCRIPT` 字符串时，也要更新根目录的 `get-current-key.sh`。
- **旧版扁平 `assignments` 不再阻塞新分配**：0.3.0 在计算 bash 脚本的可用列表时，把旧版扁平格式分配（顶层 key 是 sessionId 而非 provider）视为“已占用”，导致从 0.2.4 升级的用户残留的扁平分配阻塞了每个新会话的选 key，报“所有 key 都在冷却”。`getProviderAssignments()` 已把旧版扁平格式视为空，bash 脚本也不应把它们当作占用约束。

## [0.3.0] - 2026-06-02

### Changed
- **按需分配 + provider 白名单**：`session_start` 不再预分配 key；会话 → provider 绑定改为在 `model_select` 事件中按需建立。`turn_end` 错误处理现在检查 provider 白名单：若当前 `ctx.model.provider` 不在 `keys.json` 注册的 provider 集合中，立即返回，不切 key、不重试、不发 key-pool 通知。

### Fixed
- **不处理范围外的错误**：使用非托管 provider（如 zai/GLM 或 openai-codex）的会话返回 429 时，key-pool 曾错误地认为是自己的某个 key 出问题，切 key、重试并触发熔断，导致用户看到“连续 429/配额错误；自动重试已停止”等与实际错误无关的消息。现在 zai 等单 key provider 的 429 错误原样传给用户，key-pool 不介入。

### Added
- **bash 脚本按 provider 选 key**：读取新的环境变量 `PI_KEY_POOL_PROVIDER`，从该 provider 的 key 子集中分配；未设置时回退到 `keys.json` 中第一个带 provider 的 key。
- **`autoConfigureModelsJson` 遍历所有托管 provider**：此前只把 `keys[0].provider` 注入 bash 脚本；现在 `keys.json` 中出现的每个 provider 都会注入。
- **`.key-state` 按 provider 分桶**：`assignments: { [provider]: { [sessionId]: { keyIndex, since } } }`；旧版扁平格式仍可读（向后兼容），首次 `model_select` 后自动写入新格式。
- **集成测试** `tests/scenarios.bash.sh` 与**单元测试** `tests/logic.test.ts`，覆盖 9 个 GWT 验收场景与 11 个 provider 分桶边界情况。

## [0.2.4] - 2026-06-01

### Fixed
- **错误的 `MODELS_FILE` 路径**：扩展把 `!bash` 注入写到 `~/.pi/models.json`，但 Pi 实际读取的是 `~/.pi/agent/models.json`（见 Pi 官方 `docs/models.md`）。这个 bug 让此前所有版本的 key-pool 运行时逻辑（会话绑定、冷却、自动切换、熔断）在当前 Pi 上完全无效。修复后，0.2.3 之前版本的用户应升级到 0.2.4。

## [0.2.3] - 2026-05-31

### Fixed
- **熔断重复的 key-pool 重试循环**：连续 429 / 配额错误后自动重发现在会停止，避免消耗用户上下文与配额的无限循环。

## [0.2.2] - 2026-05-31

### Changed
- 调整发布流程（修正 `npm publish` 触发点）。

## [0.2.1] - 2026-05-31

### Fixed
- 改进 key-pool 打包与重试逻辑。

## [0.2.0] - 2026-05-30

### Added
- **会话绑定**：每个会话独占一个 key，并行会话自动使用不同 key。
- **启动时自动迁移配置**：加载时自动补齐旧版 `pool-config.json` 字段。
- **冷却恢复**：失败的 key 带时间戳标记，到期自动恢复，无需手动重置。
- **自动 provider 检测**：从 `keys.json` 的 `provider` 字段识别 Pi provider，并自动配置 `models.json`。
- **错误分类**：三种独立策略——`capacity`（30 秒）/ `quota`（5 分钟）/ `network`（不切 key）。
- **智能重试**：失败时切 key 并自动重发最后一条用户消息。

## [0.1.0] - 2026-05-29

### Added
- **首次发布（初始 v2 版本）**：
  - 迁移到运行时目录 `~/.pi/agent/key-pool/`
  - `api-keys.txt` → `keys.json` 数据格式迁移 + 首次加载自动初始化
  - `get-current-key.sh` 注入脚本
  - `/pool-status` 命令
  - 调试模式（写入 `.key-state`）
  - 僵尸会话清理（TTL 1 小时）
  - README + npm 发布准备就绪

[Unreleased]: https://github.com/ssdiwu/pi-key-pool/compare/v0.2.4...HEAD
[0.2.4]: https://github.com/ssdiwu/pi-key-pool/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/ssdiwu/pi-key-pool/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/ssdiwu/pi-key-pool/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/ssdiwu/pi-key-pool/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/ssdiwu/pi-key-pool/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/ssdiwu/pi-key-pool/releases/tag/v0.1.0
