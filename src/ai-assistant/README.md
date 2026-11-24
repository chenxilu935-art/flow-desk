# Optional AI Assistant — Codex integration

The Workbench uses the existing local **Codex CLI**, in a new independent,
ephemeral background session for each analysis. The current desktop chat need
not be open. There is no DeepSeek fallback, API endpoint field or API key field.

The current isolated deployment is `tests/phase3b2-codex-vault`, local extension
`program-office-manual-actions` version 0.3.0, on Obsidian 1.12.7. The old
`tests/phase3b2-ai-vault` and its accepted DeepSeek deployment remain historical
artifacts. Pre-migration source is retained in
`tests/phase3b2-codex-evidence/baseline-source/ai-assistant`.

## Open and use

Double-click `tests/phase3b2-codex-evidence/Open-Workbench.cmd`, then use
Workbench → AI Assistant → 打开 AI 助手. Enable AI for this session and paste
fictional test material. Manual operations remain independent.

Codex CLI must already be installed and signed in. `codex login status` checks
its authentication method; this migration verified CLI 0.148.0 with an existing
ChatGPT login. The Workbench does not read/copy auth.json, OAuth tokens or login
cookies, and does not install/update Codex. Codex itself manages its existing
credential cache and refresh. The displayed model is “Codex 默认模型”; the CLI
JSONL does not report a verified concrete model ID, so the receipt records
`unknown` rather than guessing one. Usage belongs to the selected Codex account.

## Isolation and transport

`codex-client.js` resolves the existing npm native Windows executable and spawns
it directly with `shell:false`, `windowsHide:true`. Materials and bounded
candidate context go through stdin, never shell command interpolation. Each run
uses `--ignore-user-config`, `--ignore-rules`, `--ephemeral`, read-only sandbox,
never approvals, disabled web search and disabled user/project instruction
loading. It disables shell, Code Mode host, apps, plugins, hooks, browser,
computer, images, memories, subagents and related tool features. A single global
zero-tools switch is not assumed; unexpected tool events stop the owned child
and invalidate the result. Never bypass the sandbox if startup fails.

Inline `workbench-http` provider settings use name OpenAI,
`requires_openai_auth=true`, `wire_api=responses`, and
`supports_websockets=false`. Codex's normal auth manager selects the official
Codex backend for ChatGPT login. No global Codex configuration is edited. HTTP
transport avoids the WebSocket timeout observed in the first connectivity probe.

The child receives only an allowlist of required environment variables; external
API keys, access tokens and provider URL overrides are not forwarded. HOME and
CODEX_HOME are preserved. CWD, logs and temporary directories are in the new
D-drive evidence directory. `--ephemeral` prevents session rollout persistence;
it does not claim that Codex's own authentication/cache never writes to disk.

The transport accepts a final JSON object only after `turn.completed`, exit 0,
and no tool activity. Recoverable startup warnings do not establish success.
Output is bounded; quota/auth failures, cancellation and timeout stop the owned
process. No taskkill-all, process-wide secret changes or session resume is used.

## Business contract and build

The existing contract, candidate reader, source labels, exact link rendering,
Case version checks, in-memory edit/copy/discard and cache behavior remain.
There are no AI business create/modify/delete, link-write or email APIs. Only
ordinary Markdown in the allowlisted test Vault is read; templates, system
notes, configuration, Trash and production records are excluded.

Legal JSON with an invalid business structure can receive at most one correction
in another independent Codex session. Incomplete/non-JSON CLI protocol output
fails safely without a repair; service, auth, quota and tool failures never
trigger an application retry. Drafts remain in memory and are lost on AI-off or
application restart. The reader remains limited to 50 candidates, 50,000 context
characters and 1,500 body characters per note; lack of a match is not proof that
none exists elsewhere.

Build with `python src/ai-assistant/build_extension.py`. The builder verifies the
unchanged manual source and policy, retargets only the new bundle's exact Vault
allowlist, and inlines contract/client/assistant for Obsidian's single-file
loader. Do not run the historical build scripts against old Vaults.

See `docs/phase3/Phase3B2-Codex-Migration-Report.md` and
`tests/phase3b2-codex-evidence/`. All source, reports, tests, screenshots, logs,
fictional records, Vault copies and profiles remain retained under the project's
final cleanup approval rule. No AI automatic writer is implemented.
