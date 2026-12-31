# Installing omo-psmux-bridge on Windows

A `tmux` shim, so that opencode's `oh-my-openagent` (OmO) plugin can open subagent
panes under [psmux](https://github.com/psmux/psmux) instead of real tmux. No WSL,
no Git Bash, no Cygwin.

Windows protocol smoke tested with **OpenCode v1 1.19.6**, **OmO 5.1.207**,
and **psmux 3.4.0**. The current host evidence is
[the 5.1.207 verification summary](https://github.com/danielrepublic/omo-psmux-bridge/blob/v2.0.1/.omo/evidence/omo5207-windows-verification-20261231.md),
[the auth smoke driver](https://github.com/danielrepublic/omo-psmux-bridge/blob/v2.0.1/.omo/evidence/omo5207-windows-auth-smoke-20261231.cjs),
and its [24/24 report](https://github.com/danielrepublic/omo-psmux-bridge/blob/v2.0.1/.omo/evidence/omo5207-windows-auth-report-20261231.json);
the summary records the installed 5/5 doctor, 252-assertion doctor harness,
and artifact hashes. These cover an authenticated placeholder split, respawn to
a real OpenCode attach, team `send-keys`, one-use credential-file consumption,
and sentinel absence from the call log, pane traces and descriptors. This is not
a full interactive-parity claim. The detailed source contract pins **psmux
3.4.0** (superseding the previous 3.3.8 parity baseline); runtime verification
still carries an unresolved team-resize observation, so newer runtime smoke does
not retire its workarounds.

The earlier [1.19.5/5.1.60 auth smoke](https://github.com/danielrepublic/omo-psmux-bridge/blob/v2.0.1/.omo/evidence/omo5151-windows-auth-smoke-20261029.cjs)
and [report](https://github.com/danielrepublic/omo-psmux-bridge/blob/v2.0.1/.omo/evidence/omo5160-windows-auth-report-20261104.json) remain the
historical record for the 5.1.51+ pane payload grammar. The current source
contract, [CONTRACT.md][contract], is verified against **OmO 5.1.207**, the pin
in `scripts/contract/pins.json` and the default in the doctor. The
5.1.206 → 5.1.207 comparison is the "Fourteenth discrepancy" in `CONTRACT.md`
section 0.1. Keep installing `oh-my-openagent@latest`; the drift check is
deliberate, and no number is recommended as a pin. Checked-in Windows evidence
for this pass lives under `.omo/evidence/omo5207-*`.

---

## What you need already installed

The bridge is a translator. It installs no multiplexer, no agent runtime, and no
plugin.

| | Check it with | If it is missing |
| --- | --- | --- |
| **psmux** 3.4.0 (only) | `psmux -V` | Install psmux first. The bridge cannot work without it. |
| **opencode** | `opencode -v` | Install opencode first. |
| **the OmO plugin** | your opencode config lists `oh-my-openagent` under `"plugin"` | See [Step 0](#step-0--the-one-setting-people-miss). |

---

## Step 0 — the one setting people miss

> **Without this you get zero subagent panes and no error message at all.**

`[opencode].tmux.enabled` defaults to **`false`** in the OmO plugin. With it off,
the plugin never attempts to spawn a pane — so there is nothing to report.

There are two different configuration files. Register the plugin in your
OpenCode config (`opencode.json` or `opencode.jsonc`):

```json
{
  "plugin": ["oh-my-openagent@latest"]
}
```

Enable the pane integration in your **OmO** config,
`%USERPROFILE%\.omo\omo.jsonc`, not in the OpenCode config:

```json
{
  "[opencode]": {
    "tmux": { "enabled": true }
  }
}
```

Merge these settings into the files you already have; do not replace either
whole file or overwrite an existing `[opencode]` block. OmO also accepts
`omo.json` when `omo.jsonc` is absent. A project's `.omo/omo.jsonc` can override
user settings, so check that file too when a project behaves differently.

The installer **reports** this setting and warns you if it is off. It does not
edit the file for you, because that file is yours and a setting applied silently
is a setting you never learn exists.

---

## Step 1 — install

### Option A: one line, nothing downloaded by hand

Open **PowerShell** and paste this single line:

```
iwr -useb https://github.com/danielrepublic/omo-psmux-bridge/releases/latest/download/install-bootstrap.ps1 -OutFile "$env:TEMP\omo-bridge-install.ps1"; powershell -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\omo-bridge-install.ps1"
```

That fetches a small bootstrap script, which downloads the newest release, prints
its size and sha256, unpacks it somewhere disposable, runs the installer, and
cleans up after itself. No git, no bun, no admin rights.

> This line is PowerShell, **not cmd.exe**. `iwr` is a PowerShell alias and
> `$env:TEMP` is PowerShell syntax, so pasting it into `cmd` fails before it
> downloads anything. If you are in cmd, run `powershell` first and paste the
> line at the new prompt.

### Option B: download the zip

1. Download `omo-psmux-bridge-<version>-win-x64.zip` from the
   [releases page](https://github.com/danielrepublic/omo-psmux-bridge/releases).
2. Extract it.
3. Double-click `omo-psmux-bridge\bin\install.cmd`. From a **PowerShell**
   prompt you can also run:

   ```
   & .\omo-psmux-bridge\bin\install.cmd
   ```

   In `cmd.exe` the equivalent is `.\omo-psmux-bridge\bin\install.cmd`; the `&`
   call operator is PowerShell syntax and is a parse error in cmd.

> `install.cmd` exists because a `.ps1` unpacked from a downloaded zip carries a
> Mark-of-the-Web mark, and PowerShell's default policy refuses to run those. The
> `.cmd` wrapper is not subject to that policy and passes `-ExecutionPolicy Bypass`
> to the PowerShell it starts. Double-clicking `install.ps1` directly will fail
> on a fresh download, and the error text will not explain why.

---

## Step 2 — open a NEW terminal

A running shell keeps the environment it started with. The installer changed your
**user** PATH, so only a newly started process sees it.

Then:

```
psmux
```

`psmux.cmd` is a thin wrapper that makes bare `psmux` behave like `tmux`: it
attaches to the `default` session instead of creating a new numbered one, and it
puts the bridge's `bin` directory on the PATH **of the psmux server it starts** —
which is the only way an opencode running inside psmux can find the shim.

Inside psmux:

```
opencode
```

Now subagent panes should open.

---

## Upgrading from `opencode-psmux-bridge`

Releases up to and including `v5.1.43-1` installed into
`%LOCALAPPDATA%\opencode-psmux-bridge` and put that `bin` directory first on the
user PATH. Installing this release upgrades that installation in place:

- the old user PATH entry is **replaced** by
  `%LOCALAPPDATA%\omo-psmux-bridge\bin`, which becomes the first entry. There is
  still exactly one bridge entry, never two;
- the old `state\` and `bin\state\` files (per-pane helper traces and the shim
  call log) are copied into the new root. A file that already exists in the new
  root is never overwritten;
- the old `%LOCALAPPDATA%\opencode-psmux-bridge` directory is **left in place**.
  A psmux server that was running before the upgrade may still hold files under
  it: the installer never stops or otherwise touches a psmux session. Close those
  sessions yourself, then delete the old folder manually once the new install
  works.

A competing bridge `bin` directory other than that exact legacy default is still
refused (exit 2), exactly as before. Only the one old default directory this
project shipped is treated as an upgrade source.

---

## OmO 5.1.51+ authenticated panes

OmO 5.1.51 and later (verified at 5.1.60 and 5.1.207) no longer puts
`OPENCODE_SERVER_PASSWORD` in argv. It writes a
one-use file under `%TEMP%\omo-run-auth-*\` and passes
`-e OPENCODE_SERVER_PASSWORD_FILE=<path>`; the pane command sources and deletes
that file. On Windows the bridge's helper consumes the file at pane start,
applies `OPENCODE_SERVER_PASSWORD`, and verifies the deletion. If an attach
cannot consume the file it fails closed; a placeholder keeps the pane alive.
Team mode's `send-keys` attach is rewritten to the same helper. No credential
value is written to the bridge's call log, pane trace, or descriptor.

## Team mode

OmO's team visualization (`team_create` and friends) needs one more setting
beyond Step 0. Add it alongside `tmux` in the same OmO `[opencode]` block:

```json
{
  "[opencode]": {
    "tmux": { "enabled": true },
    "team_mode": { "enabled": true, "tmux_visualization": true }
  }
}
```

Both default to `false`. With either off, OmO skips the team layout silently,
exactly like subagent panes with `tmux.enabled` off. No error, no panes.

What the bridge handles for team panes, once that is on:

| OmO sends | The bridge |
| --- | --- |
| `display -p -F ...` to find your pane | Drops the `-F` (psmux reads it as message text, so the lookup would fail and the whole layout would be skipped) |
| `set-option -p ... @omo_attach_*` per teammate pane | Forwards it to psmux and reports psmux's own result. psmux 3.4.0 stores these options (former rule 1d, retired in v2.0.0); OmO never reads the results back |
| `resize-pane -t <you> -x "30%"` | Converts it to the equivalent window sizing plus a re-applied layout, so your pane lands at about 30% |

Two limits you should know about:

- **You need PowerShell.** psmux runs pane commands through PowerShell when it
  is present (`pwsh` first, then `powershell`, then `cmd` as a last resort).
  A machine with only `cmd` is unsupported: panes may start, but the attach
  commands the bridge builds assume a PowerShell host.
- **The stale-attach-pane sweep did not work on psmux 3.3.8.** OmO periodically
  sweeps dead teammate panes the way it sweeps dead subagent panes, by reading
  back pane options. psmux 3.3.8 never stored them, so dead team panes stayed
  listed until you closed them yourself. psmux 3.4.0 now stores pane options,
  but whether the sweep works there has not been re-measured.

The full grammar, with the measured probe runs behind each row, is
[`CONTRACT.md` §3.10][contract].

---

## What the installer changed on your machine

Exactly one persistent thing:

| | |
| --- | --- |
| **What** | one entry prepended to your **user** `PATH`: `%LOCALAPPDATA%\omo-psmux-bridge\bin` |
| **What was NOT touched** | the machine (`HKLM`) `PATH`, any other `PATH` entry or its order, the registry value kind, `setx`, any psmux or opencode file |

On an upgrade from the pre-rename installation, the only PATH change is that the
legacy `opencode-psmux-bridge\bin` entry is replaced by the new one in the same
place. Every other entry keeps its order, and the registry value kind is
preserved.

Plus the files themselves, under `%LOCALAPPDATA%\omo-psmux-bridge`:

```
bin\tmux.exe                       the shim
bin\install.cmd  bin\install.ps1
bin\uninstall.ps1
bin\bridge-doctor.ps1  bin\bridge-doctor.cmd
bin\psmux.cmd  bin\opencode.cmd  bin\omo-opencode-port.ps1
runtime\Start-PaneFromDescriptor.ps1
bin\state\                       shim call log, created on first use
state\                           per-pane helper traces, created on first use
```

That `bin` directory is first on `PATH` and therefore **shadows** three command
names: `tmux`, `psmux`, and `opencode`. That is intentional — it is the only way
the shim gets invoked — but it means `where opencode` and `where psmux` will name
files in the bridge directory rather than the originals. Both wrappers delegate to
the real program when they are not bridging.

---

## When it does not work

Run the doctor. It is **read-only** — it starts nothing, kills nothing, writes
nothing — and it names which of its five gates is responsible in one screen:

```
& "$env:LOCALAPPDATA\omo-psmux-bridge\bin\bridge-doctor.cmd"
```

The five gates it checks:

| Gate | Meaning |
| --- | --- |
| **PATH** | the first `tmux` on `PATH` is not this bridge, or the bridge `bin` directory is absent |
| **STALE** | a psmux server started **before** the bridge was on `PATH`. Panes inherit the *server's* environment and no client attach can change it. **Restart psmux.** |
| **PORT** | neither a valid `OPENCODE_PORT` override nor a reachable OpenCode health endpoint. With a valid override, a failed `/global/health` probe warns without failing this gate. |
| **CONFIG** | `tmux.enabled` is not `true`. See [Step 0](#step-0--the-one-setting-people-miss). |
| **VERSION** | the cached OmO alias and backing manifests must agree on the pinned or a verified-equivalent version, and the bundle must match all 12 source anchors. This does not prove which plugin OpenCode loaded. |

`STALE` is the one that catches everyone. If you installed the bridge into a
psmux that was already running, every pane that server opens will keep resolving
the old `tmux`. Quit psmux entirely and start it again.

Every invocation is also logged to
`%LOCALAPPDATA%\omo-psmux-bridge\bin\state\shim-calls.jsonl`, one line per
call, with credential values redacted.

---

## Uninstall

```
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\omo-psmux-bridge\bin\uninstall.ps1"
```

It removes only that one `PATH` entry, leaves every other entry in its original
order, never touches the machine `PATH`, and reports whether the directory itself
could be deleted right now. Deleting
`%LOCALAPPDATA%\omo-psmux-bridge` afterwards leaves nothing behind.

Remember to also set `"tmux": { "enabled": false }` or remove the key in the
OmO `[opencode]` block from Step 0,
otherwise opencode still believes it should be managing panes.

---

## When you can delete this entirely

Each workaround the bridge performs exists because of a specific psmux defect,
and each can be dropped when the fix ships **in a release**. The tracked table,
with the upstream commit for every row, is
[`CONTRACT.md` §8][contract]. It is deliberately not computed by comparing
version strings: `3.3.9` might contain a given fix or might not, and nothing in
the string says which.

Retired in v2.0.0 — the support floor is exactly psmux 3.4.0, so these are
gone, not dormant:

- the `respawn-pane` `--` insertion (§7.1)
- the rule 1a `%` strip on `main-pane-width` / `main-pane-height` (§3.9)
- the rule 1d suppression of `set-option -p ... @omo_attach_*` (§3.10)

Live, because their upstream cause is still present at 3.4.0:

- rule 1b (re-apply the layout after the sizing option)
- rule 1c (suppress `resize-pane -x` / `-y` cell counts)
- rule 1e (rewrite the team resize to the sizing option plus a re-applied layout)
- rule D0 (drop the non-final `-F` on `display` / `display-message`)
- rule 1f (authenticated team `send-keys` rewritten to the helper)
- the env-slot/file credential delivery (§7.2) — the credential boundary, kept
  deliberately rather than as a version shim

[contract]: https://github.com/danielrepublic/omo-psmux-bridge/blob/v2.0.1/CONTRACT.md
