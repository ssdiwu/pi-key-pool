# Changelog

This project follows the basic format of [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). For tagged releases, use the version from the Git tag. The tagged release is maintained by the release owner in this English `CHANGELOG.md`; daily user-perceivable changes are recorded in the Chinese `CHANGELOG-zh.md` in this repository. Both files contain user-perceivable facts only and ship in the npm package.

For new releases, use headings in the format `## [x.y.z] - YYYY-MM-DD`. When an entry can be linked unambiguously to a GitHub issue, append `(#xx)`. Historical entries keep their original heading format.

## [0.4.0] - 2026-12-04

- The key pool and the current-key helper follow Pi's agent directory. The directory is resolved against the current agent directory on every read and write, so starting with `--agent-dir` or switching the directory in the middle of a session both take effect (previously it was cached when the extension loaded, and `--agent-dir` fell back to `~/.pi/agent`). `PI_KEY_POOL_DIR` can name the pool directory on its own; the `~/` prefix is supported, relative paths should be avoided (the helper resolves them against the `PWD` of the moment in its subprocess); the helper requires `HOME` only when it actually needs it, so it runs in an environment without `HOME` when an absolute directory is given explicitly. Model configuration still uses the current agent's `models.json`.

## [0.3.3] - 2026-11-25

### Changed

- Includes English and Chinese usage guides and release notes for Pi 1.6.0 users.

## [0.3.2] - 2026-06-02

### Fixed
- **Key-switch status is no longer injected into LLM context**: the old `turn_end` error handler pushed key-switch status with
  `pi.sendMessage({ customType: "key-pool", content: "⚠️ #1 [quota]..." })`.
  pi-coding-agent's `sendCustomMessage` implementation pushes custom_message into
  `agent.state.messages`, so the AI could see a message like "key-pool: switched key #1 → #2" on the next
  turn and mistakenly think the user wanted it to switch models. This is now a UI-only `ctx.ui.notify(...)` notification that never enters the LLM context.

### Added
- **Regression test** `tests/no-leak-to-llm.test.ts`: statically asserts that the number of `pi.sendMessage` calls
  must be 0 and that `pi.sendUserMessage` passes the original user content.

## [0.3.1] - 2026-06-02

### Fixed
- **Synced the repo-root `get-current-key.sh`**: 0.3.0 missed the standalone script at the repository root
  (it is not deployed from the `GET_CURRENT_KEY_SCRIPT` string in `extensions/index.ts`).
  Future build agents should update the root `get-current-key.sh` whenever they change the
  `GET_CURRENT_KEY_SCRIPT` string.
- **Legacy flat `assignments` no longer block new allocations**: 0.3.0 treated legacy flat-format assignments
  (top-level keys are sessionId rather than provider) as "taken" when computing the bash script's available list,
  so leftover flat assignments from users upgrading from 0.2.4 blocked key selection for every new session,
  reporting "all keys are cooling". `getProviderAssignments()` already treats the legacy flat format as empty,
  and the bash script should not use them as taken constraints either.

## [0.3.0] - 2026-06-02

### Changed
- **On-demand allocation + provider allowlist**: `session_start` no longer pre-allocates keys; session → provider bindings are now
  established on demand in the `model_select` event. `turn_end` error handling now checks a provider allowlist: if the current
  `ctx.model.provider` is not in the set of providers registered in `keys.json`, it returns immediately without switching keys, retrying,
  or sending a key-pool notification.

### Fixed
- **Out-of-scope error handling**: when a session using a non-managed provider (such as zai/GLM or openai-codex) returned 429,
  key-pool wrongly assumed one of its managed keys was at fault and switched keys, retried, and tripped the circuit breaker, causing users to see
  "consecutive 429/quota errors; auto retry stopped" and other messages unrelated to the actual error. 429 errors from
  single-key providers such as zai now propagate to the user unchanged, with no key-pool intervention.

### Added
- **Provider-specific key selection in the bash script**: reads the new `PI_KEY_POOL_PROVIDER` environment variable and allocates from that provider's
  key subset; when unset, falls back to the first key in `keys.json` that has a provider.
- **`autoConfigureModelsJson` iterates over all managed providers**: previously only `keys[0].provider` was injected into the
  bash script; now every provider appearing in `keys.json` is injected.
- **`.key-state` is bucketed by provider**: `assignments: { [provider]: { [sessionId]: { keyIndex, since } } }`;
  the legacy flat format remains readable (backward compatible), and the new format is written automatically after the first `model_select`.
- **Integration tests** `tests/scenarios.bash.sh` and **unit tests** `tests/logic.test.ts`, covering 9 GWT
  acceptance scenarios + 11 provider-bucketing edge cases.

## [0.2.4] - 2026-06-01

### Fixed
- **Wrong `MODELS_FILE` path**: the extension wrote its `!bash` injection to `~/.pi/models.json`, but Pi actually reads
  `~/.pi/agent/models.json` (see Pi's official `docs/models.md`). This bug made all earlier versions' key-pool runtime
  logic (session binding, cooldown, automatic switching, circuit breaking) completely ineffective on current Pi. After the fix, affected users
  on releases before 0.2.3 should upgrade to 0.2.4.

## [0.2.3] - 2026-05-31

### Fixed
- **Circuit-break repeated key-pool retry loops**: automatic resends now stop after consecutive 429 / quota errors, avoiding an infinite loop that consumed the user's
  context and quota.

## [0.2.2] - 2026-05-31

### Changed
- Adjusted the release process (corrected the `npm publish` trigger point).

## [0.2.1] - 2026-05-31

### Fixed
- Improved key-pool packaging and retry logic.

## [0.2.0] - 2026-05-30

### Added
- **Session binding**: each session exclusively owns a key, and parallel sessions automatically use different keys.
- **Automatic config migration at startup**: legacy `pool-config.json` fields are filled in automatically on load.
- **Cooldown recovery**: failed keys are marked with a timestamp and recover automatically when it expires, with no manual reset needed.
- **Auto provider detection**: detects Pi providers from the `provider` field in `keys.json` and configures
  `models.json` automatically.
- **Error classification**: three independent policies — `capacity` (30s) / `quota` (5min) / `network` (no key switch).
- **Smart retry**: switches keys on failure and automatically resends the last user message.

## [0.1.0] - 2026-05-29

### Added
- **First release (initial v2 version)**:
  - Moved to the runtime directory `~/.pi/agent/key-pool/`
  - `api-keys.txt` → `keys.json` data-format migration + automatic init on first load
  - `get-current-key.sh` injection script
  - `/pool-status` command
  - Debug mode (writes `.key-state`)
  - Zombie session cleanup (TTL 1h)
  - README + npm release readiness

[Unreleased]: https://github.com/ssdiwu/pi-key-pool/compare/v0.2.4...HEAD
[0.2.4]: https://github.com/ssdiwu/pi-key-pool/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/ssdiwu/pi-key-pool/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/ssdiwu/pi-key-pool/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/ssdiwu/pi-key-pool/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/ssdiwu/pi-key-pool/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/ssdiwu/pi-key-pool/releases/tag/v0.1.0
