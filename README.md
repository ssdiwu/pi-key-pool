# pi-key-pool

English | [简体中文](./README-zh.md)

> API Key Pool Manager for [pi](https://github.com/earendil-works/pi) — session-based rotation, cooldown recovery, smart retry, and error classification.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Why

When you have multiple API keys and want to:

- **Distribute load** across keys — each new conversation uses a different key
- **Auto-recover** from transient errors — failed keys cool down and come back automatically
- **Retry transparently** — when a key fails, switch to the next one and retry without user intervention
- **Stop retry loops** — consecutive 429/quota errors stop automatic re-send instead of repeating the same user message
- **Debug easily** — see exactly what happened when things go wrong

## Features

| Feature | Description |
|---------|-------------|
| **Session-based binding** | Each session is bound to a unique key — parallel sessions use different keys automatically |
| **Cooldown recovery** | Failed keys enter timed cooldown, auto-recover when expired. No manual reset needed |
| **Smart retry + breaker** | On quota/capacity error → switch key → auto-retry last message; consecutive 429/quota errors stop auto-retry and show cooldown wait |
| **Error classification** | 3 tiers: `capacity` (30s) / `quota` (5min) / `network` (no switch). Independent strategy per type |
| **Zombie cleanup** | Auto-clean stale session bindings on startup (TTL: 1 hour) |
| **Auto provider detection** | Reads `provider` field from `keys.json`, auto-configures `models.json`. No hardcoded providers |
| **Debug mode** | Optional error logging to `.key-state`, visible in `/pool-status` |
| **Zero-config basics** | Drop keys in → works out of the box |

## Quick Start

```bash
# Install
pi install npm:pi-key-pool

# Or from git
pi install git:github.com/ssdiwu/pi-key-pool
```

Then configure your keys (see [Setup](#setup)).

## Setup

### 1. Create key pool

The examples below use the default agent directory. With `--agent-dir` or `PI_CODING_AGENT_DIR`, Pi reads `models.json` from that directory and the pool uses its `key-pool/` subdirectory. Set `PI_KEY_POOL_DIR` to use a different pool, including an existing one (`~/` is expanded). Use an absolute path: a relative path is resolved against the calling shell's `PWD` when the helper script runs, which can point at a different pool. When running the helper outside Pi, set the same environment variables.

Edit `~/.pi/agent/key-pool/keys.json`:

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

> The `provider` field must match a pi provider name (e.g. `xiaomi-token-plan-cn`, `anthropic`, `openai-codex`). The extension auto-detects it and configures `models.json`.

### 2. Reload pi

```
/reload
```

That's it. The extension will:
- Auto-create `~/.pi/agent/key-pool/` directory on first load
- Auto-generate `pool-config.json` with defaults
- Auto-deploy `get-current-key.sh` into the runtime directory
- Auto-configure `models.json` with the correct provider + `!bash` injection

### 3. Verify

```
/pool-status
```

You should see something like:

```
Key Pool: 2 keys | #1 active | 0 cooling

  #1  tp-cuc...xxxxx... (primary)  — ◀ active
  #2  tp-cuq0...xxxxx... (backup)

Retry: 0/3 | Debug: OFF
Cooldowns: capacity=30s, quota=300s, network=off
```

## Provider Static Configuration (owned by `auth.json`, not `keys.json`)

`keys.json` is responsible for exactly one thing: **which keys a Provider rotates through** — the key string, the provider name, and the label.

**Provider static configuration** (endpoint / region / cache TTL / proxy / custom headers) always belongs in the `env` field of the matching `auth.json` entry — **not** in `keys.json`, and **not** in the shell environment.

> Why (pi 0.79.5+): the `env` of an `api_key` entry in `auth.json` is read by the pi main process and passed to the Provider SDK through `getProviderEnv(provider)`, where it takes part in building the HTTP request (composing the baseUrl, injecting cache headers, etc.). `env` is indexed **by Provider name** and has nothing to do with which key string the pool happens to be rotating; it follows automatically.

### Applicable scenarios

| Scenario | Where it goes | Example env key |
|----------|---------------|-----------------|
| Cloudflare AI Gateway account / gateway | `auth.json` | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_GATEWAY_ID` |
| Azure OpenAI deployment | `auth.json` | `AZURE_OPENAI_ENDPOINT` |
| Google Vertex region/project | `auth.json` | `GOOGLE_VERTEX_PROJECT`, `GOOGLE_VERTEX_REGION` |
| Amazon Bedrock region | `auth.json` | `AWS_REGION` |
| Cache retention / proxy | `auth.json` | Per the Provider SDK documentation |
| **Multi-key rotation / cooldown / auto-retry** | `keys.json` | — |

### Example: division of labour between the two files

```jsonc
// ~/.pi/agent/auth.json — Provider static configuration (one entry per Provider)
{
  "cloudflare-ai-gateway": {
    "type": "api_key",
    "key": "placeholder-injected-by-pool",  // placeholder; the real value is injected by the pool at runtime
    "env": {
      "CLOUDFLARE_ACCOUNT_ID": "acct-abc",
      "CLOUDFLARE_GATEWAY_ID": "gw-xyz"
    }
  }
}
```

```jsonc
// ~/.pi/agent/key-pool/keys.json — the pool itself (only key/provider/label)
{
  "keys": [
    { "key": "tp-real-key-1", "provider": "cloudflare-ai-gateway", "label": "primary" },
    { "key": "tp-real-key-2", "provider": "cloudflare-ai-gateway", "label": "backup" }
  ]
}
```

### Why `env` does not belong to `keys.json`

- `keys.json` is the pool's own state file; `env` travelling with the pool makes no sense.
- `env` is per-Provider; when the pool switches the key string, `env` should **always follow the Provider** and must not be disturbed by the pool.
- Keeping the two files on separate responsibilities avoids the trap of "you changed `env` in `keys.json` but pi never read it".

### Boundary: the bash subprocess cannot see `env`

The pool's `get-current-key.sh` is launched by pi through `execSync` and therefore **does not** inherit the `env` from `auth.json`. If you want different branches depending on the `auth.json` `env`, that is not possible — use `process.env` or redesign instead.

## How It Works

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

### Lifecycle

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

### Provider Whitelist (key behavior change)

Key-pool now only manages the providers listed in `keys.json`. Each key entry has a `provider` field, and the set of managed providers is derived from those entries.

| Provider in `ctx.model.provider` | Behavior |
|----------------------------------|----------|
| Listed in `keys.json` (e.g. `xiaomi-token-plan-cn`) | Full key-pool behavior: rotation, cooldown, auto-retry |
| NOT listed (e.g. `zai`, `openai-codex`) | **Key-pool does nothing** — original error surfaces to the user |

This prevents key-pool from incorrectly hijacking 429 errors from providers where you only have a single key (like GLM via `zai`).

### State Structure (`.key-state`)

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

Old flat format `{ "sessionId": { "keyIndex", "since" } }` is still read for backward compatibility but new writes use the bucketed format.

## Configuration

### `~/.pi/agent/key-pool/pool-config.json` (auto-created)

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

| Field | Default | Description |
|-------|---------|-------------|
| `cooldownMs.capacity` | `30000` (30s) | Overloaded / 529 errors — usually transient |
| `cooldownMs.quota` | `300000` (5min) | Rate limit / 429 errors — standard recovery |
| `cooldownMs.network` | `0` (no cooldown) | Network errors — don't blame the key |
| `maxRetries` | `3` | Max consecutive automatic retries before giving up. Set to `0` to switch keys without auto-sending the last user message |
| `assignmentTtlMs` | `3600000` (1h) | TTL for stale session assignments (zombie cleanup) |
| `debug` | `false` | Enable error logging (see below) |

### `~/.pi/agent/key-pool/keys.json`

```json
{
  "keys": [
    { "key": "sk-or-tp-your-key", "provider": "your-provider", "label": "optional" }
  ]
}
```

| Field | Required | Description |
|-------|:--------:|-------------|
| `key` | ✅ | The API key string |
| `provider` | ✅ | pi provider name (auto-detected, used to configure models.json) |
| `label` | | Display name in `/pool-status` |

## Commands

| Command | Description |
|---------|-------------|
| `/pool-status` | Show pool health, active sessions, cooldown status, recent debug log |
| `/pool-reset` | Clear all cooldown marks and debug log |
| `/pool-clean` | Clean stale session bindings (zombie cleanup) |

### Example output (debug mode ON)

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

## Error Classification

| Type | Patterns | Cooldown | Action |
|------|----------|----------|--------|
| **capacity** | `overloaded`, `capacity`, `529` | 30s | Switch + retry |
| **quota** | `429`, `rate limit`, `too many requests` | 5min | Switch + retry once; consecutive quota errors stop auto-retry |
| **network** | `connection reset`, `timeout`, `fetch failed` | 0 (none) | Don't switch |
| **unknown** | anything else | 0 | Ignore |

Each type has independent cooldown and behavior. Network errors never trigger key switching — they're usually transient infrastructure issues.

## File Structure

```
📦 pi-key-pool/                    # npm package (git repo)
├── package.json                   # pi.extensions → "./extensions/index.ts"
├── extensions/
│   ├── index.ts                   # Extension code
│   └── README.md                  # Extension directory notes
├── get-current-key.sh             # Dynamic apiKey script (deployed at runtime)
├── keys.example.json              # Key pool template
├── pool-config.example.json       # Config template
├── tests/                         # Integration and unit tests
├── CHANGELOG.md                   # Version history (English)
├── README.md                      # This file (English)
├── README-zh.md                   # Chinese counterpart of this file
├── .npmignore                     # Exclude runtime data and docs from npm
└── doc/                           # Doc entry and historical references (not shipped)

📂 ~/.pi/agent/key-pool/           # Runtime (auto-created)
├── keys.json                     # Your actual keys
├── pool-config.json              # Your config (optional)
├── .key-state                    # Runtime state (assignments + cooldowns)
├── .key-state.lock/              # Cross-process state lock (temporary)
├── .current-session              # Fallback session ID for shell script
└── get-current-key.sh            # Deployed shell script
```

## Design Decisions

### Why not modify auth.json directly?

pi loads `auth.json` **before** extensions are initialized. Writing to auth.json from an extension is too late — the current session would still use the old key.

Instead, we use `!bash get-current-key.sh` in `models.json`'s `apiKey` field. This executes on **every API request**, reading the latest `.key-state` plus `PI_KEY_POOL_SESSION_ID` (with `.current-session` as fallback) to output the correct key. No timing issues.

### Why doesn't keys.json have an `env` field?

Provider static configuration (endpoint / region / cache TTL / proxy / custom headers) is owned by the `env` field of `auth.json`, **not** by `keys.json`. Three reasons:

1. **The seam is different**: pi's `auth.json` is indexed by Provider name (one entry per Provider), while the pool's `keys.json` is a multi-key pool for the same Provider. The two have different concerns; forcing them together only degrades one of them.
2. **`env` is per-Provider** (pi 0.79.5+ `getProviderEnv(provider)` looks it up by provider name). When the pool switches the key string, `env` should always follow the Provider and must not be disturbed by the pool.
3. **The bash subprocess cannot reach it**: the pool's `!bash` is launched by `execSync` and cannot see the `auth.json` `env`; even if `keys.json` had an `env` field it would never reach the SDK, and it would mislead users.

Division of labour: `keys.json` owns the key string + provider + label, `auth.json` owns Provider static configuration. See the "Provider Static Configuration" section above.

### Why session-based binding (not rotation)?

Previous design used rotation on `/new` — but this had a critical flaw: **parallel sessions could end up with the same key** due to race conditions on the shared state file.

Session-based binding solves this:
- **Each session gets exclusive key assignment** — no race conditions
- **Parallel sessions guaranteed different keys** — true load distribution
- **Session cleanup on exit** — keys are released when session ends
- **Zombie cleanup** — stale bindings auto-expire after TTL (1 hour)

### Why shell script instead of pure TS?

pi's `models.json` supports `!bash <command>` for dynamic apiKey resolution. This is the official mechanism for runtime key injection. The shell script is deployed automatically by the extension, reads assignment state, handles cooldown fallback, and outputs the chosen key.

## vs Alternatives

| Feature | **pi-key-pool** | [pi-multi-pass](https://github.com/hjanuschka/pi-multi-pass) | [pi-high-availability](https://github.com/burggraf/pi-high-availability) |
|---------|:---:|:---:|:---:|
| Session binding | ✅ exclusive | ❌ | ❌ |
| Parallel sessions | ✅ guaranteed different keys | ❌ | ❌ |
| Cooldown recovery | ✅ time-based | ✅ 5min fixed | ✅ configurable |
| Auto-retry | ✅ transparent | ✅ | ✅ |
| Error classification | ✅ 3-tier | ❌ unified | ✅ 3-tier |
| Auto provider detect | ✅ from keys.json | ❌ manual | ❌ manual |
| Zombie cleanup | ✅ TTL-based | ❌ | ❌ |
| Debug logging | ✅ opt-in | ❌ | ❌ |
| Size | **~600 lines** | ~17K lines | ~400 lines |
| OAuth support | ❌ API keys only | ✅ full lifecycle | ✅ both |
| TUI panel | ❌ commands only | ✅ full TUI | ✅ accordion UI |

## Developing

```bash
# Clone
git clone https://github.com/ssdiwu/pi-key-pool.git
cd pi-key-pool

# Install locally (for testing)
pi install .

# Test with temporary load (no auto-load)
pi -e extensions/index.ts --print "hello" --no-session --provider <your-provider>

# Check pool status inside pi
/pool-status
```

## Testing

The repo ships with integration + unit tests covering the 9 GWT scenarios.

```bash
# 集成测试：bash 脚本逻辑（需要 python3 + node）
bash tests/scenarios.bash.sh

# 单元测试：核心 provider 分桶与选择逻辑（需要 bun）
bun tests/logic.test.ts
```

Tests use a temporary `keys.json` / `.key-state` under `$PI_KEY_POOL_TEST_DIR` (default `/tmp/key-pool-test`) so they never touch your real `~/.pi/agent/key-pool`.

The repository has **no unified `npm test` script** — the two commands above are the actual verification entry points. Do not report an npm test status that was never run.

## Documentation and Core Contracts

| Entry point | What it answers |
|-------------|-----------------|
| [`AGENTS.md`](./AGENTS.md) | Agent boundary: key safety, single-source-of-truth state model, verification entry points, doc and Git rules |
| [`extensions/README.md`](./extensions/README.md) | Extension directory responsibilities and runtime files under `~/.pi/agent/key-pool/` |
| [`doc/README.md`](./doc/README.md) | Documentation navigation: current bodies, decisions, evidence and history |
| [`doc/references/`](./doc/references/) | Source, verification and historical material — not current authority |
| [`CHANGELOG.md`](./CHANGELOG.md) | Released version history (English) |

Contract-critical behavior (config schema, error classification, state transitions, commands) lives in this README and the implementation; the security boundary lives in `AGENTS.md`.

## Contributing

PRs and issues are welcome.

- This README has two language versions: [`README.md`](./README.md) (English) and [`README-zh.md`](./README-zh.md) (Chinese). Change both in the same commit; the two must stay semantically in sync.
- The contribution and collaboration rules are in [`AGENTS.md`](./AGENTS.md) and [`doc/README.md`](./doc/README.md).
- Daily changelog entries are kept in Chinese in [`CHANGELOG-zh.md`](./CHANGELOG-zh.md) in this repository; the English [`CHANGELOG.md`](./CHANGELOG.md) is updated per version at release time with the same user-perceivable facts. Both changelogs and both READMEs ship in the npm package.
- Do not commit, push, tag or `npm publish` without explicit approval from the maintainer.

## License

[MIT](LICENSE)
