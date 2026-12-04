# extensions

该目录包含 `pi-key-pool` 的 pi 扩展入口代码。

## 入口

- `index.ts`：注册 key pool 扩展，负责读取运行时配置、分配 API Key、处理错误分类、冷却和自动重试。

## 运行时文件

扩展在当前 Pi agent 目录的 `key-pool/` 子目录（默认 `~/.pi/agent/key-pool/`）下维护以下文件。设置 `PI_KEY_POOL_DIR` 可覆盖池目录。

- `keys.json`：用户配置的 Key 池。
- `pool-config.json`：冷却、重试和调试配置。
- `.key-state`：session 绑定、冷却和重试状态。
- `get-current-key.sh`：供 `models.json` 使用的 `!bash` Key 注入脚本。

## 验证

验证入口见仓库根 `AGENTS.md` 的「验证」一节：`bash tests/scenarios.bash.sh` 与 `bun tests/logic.test.ts`。本文件不另定验证命令。
