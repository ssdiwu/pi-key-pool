# pi-key-pool — Agent 规范

## 文件职责与阅读顺序

- 本文件只记录 API Key 池长期安全、状态和验证边界；配置格式、安装与当前行为见 `README.md`、`extensions/README.md`、示例配置和测试。
- 文档导航从 `doc/README.md` 进入：现行正文留在原位，来源、验证与历史材料在 `doc/references/`，不在其中查现行规格。
- 修改前读取 provider 分桶、会话绑定、错误分类和持久化实现，不把当前冷却秒数复制为长期规范。

## 安全与状态边界

- Key 只从用户配置读取，不硬编码、不进入 prompt、模型上下文、日志、状态展示、测试夹具或错误消息；任何模式都不得输出完整 Key。
- 同一会话的绑定、provider 隔离、失败冷却和恢复必须由单一状态模型承担，不能在 shell 与 TypeScript 间产生双轨真相。
- 429、quota、capacity、auth 与 network 错误按当前测试契约分类；自动重试必须有上限、退避与停止条件。
- 状态文件写入需原子化并处理并发、损坏和旧格式；迁移前保留可恢复路径，不静默丢失用户配置。
- 外部 provider 调用只在用户授权和最小请求范围内进行；测试优先使用脱敏夹具。
- 调试先建立确定性场景，连续两次同类失败且范围未缩小时停止原路径。

## 验证

当前仓库没有统一的 `npm test` script；以下两个仓库直接命令是现有验证入口，不得虚构 npm 测试状态：

```bash
bash tests/scenarios.bash.sh
bun tests/logic.test.ts
```

凭据隔离改动还需运行防泄漏测试并检查输出；真实多会话/provider 冒烟只使用授权配置。未做真实请求时明确说明。

## 文档与 Git

- 配置 schema、错误分类、状态迁移、命令或安装行为变化时同步 README 与示例配置。
- 新的来源、验证与历史材料放 `doc/references/`，不要写进 `README.md` 或本文件。
- 用户可感知变化才进入 `CHANGELOG.md`。
- 未经用户明确要求，不执行 commit、push、tag、npm publish 或修改用户 Key 配置。

## 双语与发布约定

- `README.md`（英文）与 `README-zh.md`（中文）是同一份用户说明的两版，改动时同一次提交内同步，语义必须一致；公开贡献说明以两版 README 与 `doc/README.md` 的导航为准，不得只改一版。
- 两份变更日志都在本 GitHub 仓库维护：`CHANGELOG.md` 是英文发布记录，`CHANGELOG-zh.md` 是中文日常记录；两份只写用户可感知事实，不写验证日志、内部过程或纯文档整理。
- 日常用中文把已完成的用户可感知变化写入 `CHANGELOG-zh.md`；准备发布（release）时按版本把同一版本的用户可感知条目同步进英文 `CHANGELOG.md`，两份都保留该版本记录，并核对版本、日期与 issue 链接。
- `README.md` 是英文默认版（npm 默认展示），`README-zh.md` 是同包附带的中文版；两份 README 与两份 changelog 都随 npm 包发布。发布前用 `npm pack --dry-run --ignore-scripts --json` 核对清单包含 `README.md`、`README-zh.md`、`CHANGELOG.md`、`CHANGELOG-zh.md`。
- `doc/` 下的内部资料可用中文，与公开 README 的语言无关；`doc/README.md` 顶部保留英文贡献导航，中文原文留在其后。
