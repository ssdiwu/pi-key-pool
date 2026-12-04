/**
 * key-pool 路径解析。
 *
 * pi 会在模块全部加载完成后才应用 `--agent-dir`（写入 `PI_CODING_AGENT_DIR`），
 * 因此 `getAgentDir()` 的结果不能在模块顶层缓存成常量，否则带 `--agent-dir`
 * 启动时会静默退回 `~/.pi/agent`。调用方每次需要路径时用 `resolvePoolPaths()` 现算。
 */

import { homedir } from "node:os";
import { join, resolve } from "node:path";

export interface PoolPaths {
	/** pi 的 agent 配置目录（`~/.pi/agent` 或 `PI_CODING_AGENT_DIR` / `--agent-dir`）。 */
	agentRoot: string;
	/** key-pool 工作目录，默认 `<agentRoot>/key-pool`，`PI_KEY_POOL_DIR` 可覆盖。 */
	agentDir: string;
	keysFile: string;
	stateFile: string;
	lockDir: string;
	configFile: string;
	sessionFile: string;
	scriptFile: string;
	modelsFile: string;
}

export interface PoolPathInput {
	/** pi 的 agent 目录；通常传 `getAgentDir()` 的返回值。 */
	agentDir?: string;
	/** `PI_KEY_POOL_DIR` 的值，可带 `~/` 前缀。 */
	keyPoolDir?: string;
	homeDir?: string;
}

/** 展开 `~` 与 `~/...`；其余原样返回。 */
export function expandHome(value: string, homeDir = homedir()): string {
	if (value === "~") return homeDir;
	if (value.startsWith("~/")) return join(homeDir, value.slice(2));
	return value;
}

export function resolvePoolPaths(input: PoolPathInput = {}): PoolPaths {
	const homeDir = input.homeDir ?? homedir();
	const agentRootInput = input.agentDir?.trim();
	const agentRoot = resolve(expandHome(agentRootInput || join(homeDir, ".pi", "agent"), homeDir));

	const poolInput = input.keyPoolDir?.trim();
	const agentDir = poolInput ? resolve(expandHome(poolInput, homeDir)) : join(agentRoot, "key-pool");

	return {
		agentRoot,
		agentDir,
		keysFile: join(agentDir, "keys.json"),
		stateFile: join(agentDir, ".key-state"),
		lockDir: join(agentDir, ".key-state.lock"),
		configFile: join(agentDir, "pool-config.json"),
		sessionFile: join(agentDir, ".current-session"),
		scriptFile: join(agentDir, "get-current-key.sh"),
		modelsFile: join(agentRoot, "models.json"),
	};
}
