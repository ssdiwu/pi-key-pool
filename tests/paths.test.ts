// 路径解析回归测试：确保 key-pool 目录跟随 pi 的 agent 目录，而不是固定 ~/.pi/agent。
// 只用 node:test + 纯函数，不需要 pi 运行时。

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { expandHome, resolvePoolPaths } from "../extensions/paths.ts";

const HOME = "/home/tester";

test("默认使用 agent 目录下的 key-pool", () => {
	const p = resolvePoolPaths({ agentDir: join(HOME, ".pi", "agent"), homeDir: HOME });
	assert.equal(p.agentRoot, join(HOME, ".pi", "agent"));
	assert.equal(p.agentDir, join(HOME, ".pi", "agent", "key-pool"));
	assert.equal(p.keysFile, join(p.agentDir, "keys.json"));
	assert.equal(p.modelsFile, join(p.agentRoot, "models.json"));
});

test("自定义 agent 目录（--agent-dir / PI_CODING_AGENT_DIR）生效", () => {
	const p = resolvePoolPaths({ agentDir: "/tmp/profile-b/agent", homeDir: HOME });
	assert.equal(p.agentDir, "/tmp/profile-b/agent/key-pool");
	assert.equal(p.modelsFile, "/tmp/profile-b/agent/models.json");
});

test("PI_KEY_POOL_DIR 覆盖池目录，但不改 agent 目录", () => {
	const p = resolvePoolPaths({
		agentDir: "/tmp/profile-b/agent",
		keyPoolDir: "/tmp/pool",
		homeDir: HOME,
	});
	assert.equal(p.agentDir, "/tmp/pool");
	assert.equal(p.agentRoot, "/tmp/profile-b/agent");
	assert.equal(p.configFile, "/tmp/pool/pool-config.json");
	assert.equal(p.modelsFile, "/tmp/profile-b/agent/models.json");
});

test("PI_KEY_POOL_DIR 支持 ~ 与 ~/，不再拼成 cwd 下的 ~", () => {
	assert.equal(resolvePoolPaths({ agentDir: "/a", keyPoolDir: "~", homeDir: HOME }).agentDir, HOME);
	assert.equal(
		resolvePoolPaths({ agentDir: "/a", keyPoolDir: "~/pools/main", homeDir: HOME }).agentDir,
		join(HOME, "pools", "main"),
	);
	assert.equal(expandHome("~", HOME), HOME);
	assert.equal(expandHome("~/x", HOME), join(HOME, "x"));
	assert.equal(expandHome("/abs/x", HOME), "/abs/x");
});

test("PI_KEY_POOL_DIR 为空白时忽略", () => {
	for (const value of ["", "   "]) {
		const p = resolvePoolPaths({ agentDir: "/tmp/a", keyPoolDir: value, homeDir: HOME });
		assert.equal(p.agentDir, join("/tmp/a", "key-pool"));
	}
});

test("未提供 agentDir 时回落到 ~/.pi/agent", () => {
	const p = resolvePoolPaths({ homeDir: HOME });
	assert.equal(p.agentRoot, join(HOME, ".pi", "agent"));
	assert.equal(p.agentDir, join(HOME, ".pi", "agent", "key-pool"));
});

test("扩展入口不在模块顶层缓存 getAgentDir()", () => {
	const source = readFileSync(new URL("../extensions/index.ts", import.meta.url), "utf-8");
	const topLevelAssignment = /^(?:const|let|var)\s+[\w$]+\s*=\s*(?:resolve\()?getAgentDir\(\)/m;
	assert.equal(
		topLevelAssignment.test(source),
		false,
		"顶层缓存 getAgentDir() 会让 --agent-dir 静默退回 ~/.pi/agent；改为需要时现算",
	);
});
