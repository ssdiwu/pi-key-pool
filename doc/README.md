# pi-key-pool 文档入口

本文件只做入口导航，不重复任何规格内容。规格正文仍留在各自原位。

## 阅读顺序

| 类型 | 位置 | 负责什么 |
|------|------|----------|
| 现行正文 | [`../README.md`](../README.md) | 用户说明与现行规格：安装、配置 schema、错误分类、命令、状态结构、生命周期 |
| 现行正文 | [`../extensions/README.md`](../extensions/README.md) | 扩展目录职责与运行时文件说明 |
| 现行规范 | [`../AGENTS.md`](../AGENTS.md) | Agent 长期边界、验证入口、文档与 Git 规则 |
| 现行记录 | [`../CHANGELOG.md`](../CHANGELOG.md) | 已发生的版本变更（不是决策档案） |
| 决策 | [`../README.md` 的 Design Decisions](../README.md#design-decisions) | 难逆转决定：`!bash` 注入机制、按 session 绑定而非轮转、Provider 静态配置归 `auth.json` |
| 决策来源 | [`references/task/`](references/task/) | 「按需分配 + provider 白名单判断」的任务方案与权衡记录（历史工单格式） |
| 证据与历史 | [`references/`](references/) | 修复报告、发包记录、历史结构说明——来源与验证材料，不是现行权威 |

## 说明

- 本仓库没有独立的决策档案目录；已知决策的权威表述在 `README.md` 的 Design Decisions 段，方案 B 的完整讨论记录在 `references/task/`。
- 本仓库没有 `PLAN.md`，当前执行状态没有唯一正文，以 `../CHANGELOG.md` 的 `[Unreleased]` 为准。
- 本机排查的原始产物放在仓库根的 `.artifacts/`，该目录被 Git 忽略，不作为现行依据。
- 改动前先读 [`../AGENTS.md`](../AGENTS.md) 的安全与状态边界；改动后按其「验证」一节跑仓库直接命令。
