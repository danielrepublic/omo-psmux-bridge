# OmO 5.1.207 Windows verification (2026-12-31)

Tested on Windows x64 with OpenCode v1 **1.19.6**, OmO **5.1.207**, and
psmux **3.4.0**. The existing psmux server was not restarted.

| Check | Observed result |
| --- | --- |
| OmO cache | `oh-my-openagent` and its exact `oh-my-opencode` dependency both 5.1.207. The backing bundle matched the npm package: 9,298,534 bytes, 257,252 lines, SHA-256 `ebd375d97fe70de4cfd091f5a6687d23b255c68696cb4ce209677a578ebd7e94`. |
| Contract | 195 citations checked, 0 problems. See the [Fourteenth discrepancy](../../CONTRACT.md) for the 5.1.206 → 5.1.207 comparison. |
| Windows doctor harness | 18 cases, 252 passed, 0 failed, 0 skipped; 12 source anchors. Ran on the staged candidate before installation. |
| Installed bridge | `install.cmd` exited 0; all ten installed payload files matched the staged candidate. Shim: Bun 1.4.2, Windows x64, SHA-256 `a78ef253edceed70a17d7bafd7976f3b18d153a8150ed2c4b9b3a4eb318faca1`. |
| Installed doctor | 5/5 checks passed, exit 0, 12/12 anchors. The owned loopback OpenCode server answered HTTP 200 at `/global/health` and returned 23 entries including OmO agents at `/agent`. |
| File-backed pane smoke | [24/24 assertions passed](omo5207-windows-auth-report-20261231.json) using the [smoke driver](omo5207-windows-auth-smoke-20261231.cjs) on the staged bridge. The placeholder banner, attach after respawn, and team `send-keys` all worked. Each one-use auth file was consumed and the synthetic credential was absent from the bridge logs, traces, and descriptors checked. Runtime TUI plugin metadata reported 5.1.207 after attach. |

The initial OpenCode plugin CLI refresh opened and rewrote the live SQLite
file. The cache guard rolled back that attempt. We then activated the
verified cache without running the CLI again, leaving the prior cache and
bridge payload as rollback copies. Config, auth, PATH, and the live database
were unchanged across the guarded cache activation and bridge install. The
live doctor and pane smoke ran with scratch data and SQLite paths. Both owned
OpenCode servers and the smoke's private psmux namespace were stopped after
testing; the live database hash was unchanged during those tests.

The public report retains assertion outcomes, versions, and cleanup status,
not machine-local paths, raw pane output, session IDs, or credential values.
This is a pane protocol smoke, not full interactive parity or a model request.
