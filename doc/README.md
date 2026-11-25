# pi-key-pool Documentation Entry

English navigation, with the original Chinese text preserved below.

| Document | What it answers |
|----------|-----------------|
| [`../README.md`](../README.md) | User-facing guide and current spec: install, config schema, error classification, commands, state structure, lifecycle (English) |
| [`../README-zh.md`](../README-zh.md) | The same guide in Chinese |
| [`../extensions/README.md`](../extensions/README.md) | Extension directory responsibilities and runtime files |
| [`../AGENTS.md`](../AGENTS.md) | Agent boundary, verification entry points, doc and Git rules |
| [`../CHANGELOG.md`](../CHANGELOG.md) | Released version history (English) |
| [`references/`](./references/) | Source, verification and historical material — not current authority |

**Contributing**: keep the English `README.md` (npm default) and the Chinese `README-zh.md` in sync in the same commit; daily changelog entries live in Chinese in `../CHANGELOG-zh.md`, and the English `../CHANGELOG.md` is updated per version at release time with user-perceivable facts only. Both READMEs and both changelogs ship in the npm package. Verification entry points are the two direct commands in `../AGENTS.md` — this repository has no unified `npm test` script. Do not commit, push, tag or publish without explicit maintainer approval.

---

# pi-key-pool 文档入口

本文件只做入口导航，不重复任何规格内容。规格正文仍留在各自原位。

## 阅读顺序

| 类型 | 位置 | 负责什么 |
|------|------|----------|
| 现行正文 | [`../README.md`](../README.md) | 用户说明与现行规格：安装、配置 schema、错误分类、命令、状态结构、生命周期 |
| 现行正文 | [`../README-zh.md`](../README-zh.md) | 同一份说明的中文版 |
| 现行正文 | [`../extensions/README.md`](../extensions/README.md) | 扩展目录职责与运行时文件说明 |
| 现行规范 | [`../AGENTS.md`](../AGENTS.md) | Agent 长期边界、验证入口、文档与 Git 规则 |
| 现行记录 | [`../CHANGELOG.md`](../CHANGELOG.md) | 已发生的版本变更（不是决策档案） |
| 决策 | [`../README.md` 的 Design Decisions](../README.md#design-decisions) | 难逆转决定：`!bash` 注入机制、按 session 绑定而非轮转、Provider 静态配置归 `auth.json` |
| 决策来源 | [`references/task/`](references/task/) | 「按需分配 + provider 白名单判断」的任务方案与权衡记录（历史工单格式） |
| 证据与历史 | [`references/`](references/) | 修复报告、发包记录、历史结构说明——来源与验证材料，不是现行权威 |

## 说明

- 本仓库没有独立的决策档案目录；已知决策的权威表述在 `README.md` 的 Design Decisions 段，方案 B 的完整讨论记录在 `references/task/`。
- 本仓库没有 `PLAN.md`，也没有唯一的现行执行状态正文；已发布版本以 `../CHANGELOG.md` 与 `../package.json` 为准，日常变更在本仓中文 `../CHANGELOG-zh.md` 维护。
- 本机排查的原始产物放在仓库根的 `.artifacts/`，该目录被 Git 忽略，不作为现行依据。
- 改动前先读 [`../AGENTS.md`](../AGENTS.md) 的安全与状态边界；改动后按其「验证」一节跑仓库直接命令。
- `README.md`（英文默认）与 `README-zh.md`（中文）需在同一次提交中同步；日常 changelog 在本仓用中文写入 `../CHANGELOG-zh.md`，英文 `../CHANGELOG.md` 发布时按版本同步更新，只记用户可感知事实；两份 README 与两份 changelog 都随 npm 包发布。
