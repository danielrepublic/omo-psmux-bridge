// Regression coverage for the contracted 5.1.207 bridge-doctor anchors.
// Both the version and the line/text pairs must match the installed bundle.
//
// WHAT THE PREVIOUS VERSION OF THIS FILE GOT WRONG, because it is the whole
// reason this file was rewritten:
//
//   It asserted each check-5 anchor as two INDEPENDENT substring searches:
//       expect(doctor).toContain(`[pscustomobject]@{ Line = ${line};`)
//       expect(doctor).toContain(`Text = '${text}'`)
//   Those two searches are satisfiable by a table where the Line column and the
//   Text column have been PERMUTED against each other. Swapping the row that
//   holds `enabled: z49.boolean().default(false),` with the row that holds
//   `function resolveServerUrl(...)` -- telling the doctor that the former's
//   line holds the resolveServerUrl signature and the latter's line holds the
//   z49 default -- passes every assertion in that file, and makes the doctor's
//   drift detector report 0/11 on a perfectly healthy contracted host. That is
//   not a hypothetical: it is the exact failure recorded in the native
//   baseline, where `frozen_line_anchors_resolved=0/12` and check 5 exited 50
//   on a machine with the right package installed.
//
//   So the anchors below are read OUT of the script as (Line, Text) PAIRS by a
//   single parser, and compared as pairs. A swapped row fails. There is also a
//   test that runs the same comparator against a deliberately permuted table and
//   asserts that it REJECTS it, so this file cannot quietly go back to being
//   vacuous.
//
// The other three properties pinned here, each a real failure mode:
//
//   2. The doctor's frozen-version default must equal the machine value in
//      scripts/contract/pins.json (`omo.verifiedAgainst`). The literal is read
//      from pins.json rather than repeated here, so the pin moving cannot leave
//      a second copy of the truth behind in the test file.
//   3. The equivalent-version default must not list a version the contract says
//      was never installed (5.1.17). A name in that set satisfies half of check
//      5, so a phantom entry is a hole, not a comment.
//   4. Every `Write-*` call that concatenates must PARENTHESISE the expression.
//      Unparenthesised, PowerShell's command mode splits it into separate
//      arguments; `Write-Cause` is a simple function with one declared
//      parameter, so the surplus lands in $args and is discarded with no error.
//      Measured on Windows PowerShell 5.1: line 924 printed
//      "CAUSE the contract is frozen against " and dropped the frozen version,
//      which is the one value that sentence exists to name.
//
// NATIVE EXECUTION: reading bytes proves the SHAPE of the fix, not that PowerShell
// accepts it. Actual Windows PowerShell 5.1 runs (all harness cases, argv through
// .cmd, and the real contracted anchors read out of the INSTALLED bundle) are owned by
// the windows-runner lane and by scripts/windows/harness/doctor-harness.ps1.

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DOCTOR = `${ROOT}scripts/windows/bin/bridge-doctor.ps1`;
const LAUNCHER = `${ROOT}scripts/windows/bin/bridge-doctor.cmd`;
const HARNESS = `${ROOT}scripts/windows/harness/doctor-harness.ps1`;
const PINS = `${ROOT}scripts/contract/pins.json`;

const doctorBytes = readFileSync(DOCTOR);
const doctor = doctorBytes.toString("latin1");
const launcher = readFileSync(LAUNCHER).toString("latin1");
const harness = readFileSync(HARNESS).toString("latin1");
const pins = JSON.parse(readFileSync(PINS, "utf8")) as {
  omo: { verifiedAgainst: string; bundleGlob: string };
};

/** The contracted version, read from the pin. One source of truth. */
const CONTRACTED_VERSION = pins.omo.verifiedAgainst;

// ---------------------------------------------------------------------------
// The pair parser. This is the load-bearing piece of the file.
//
// It reads the `$anchors = @(...)` table out of the shipped script and returns
// the (Line, Text) pairs AS THE POWERShell ENGINE WOULD SEE THEM, i.e. Line and
// Text bound together on the same `[pscustomobject]@{...}` row. Matching them
// separately is what let a permuted table pass before.
type Anchor = { readonly line: number; readonly text: string };

const ANCHOR_ROW =
  /\[pscustomobject\]@\{\s*Line\s*=\s*(\d+);\s*Text\s*=\s*'((?:[^']|'')*)'\s*\}/g;

function parseAnchors(source: string): Anchor[] {
  const out: Anchor[] = [];
  for (const m of source.matchAll(ANCHOR_ROW)) {
    // PowerShell single-quoted strings escape a quote by doubling it.
    out.push({ line: Number(m[1]), text: (m[2] ?? "").replace(/''/g, "'") });
  }
  return out;
}

const shippedAnchors = parseAnchors(doctor);

/** The 12 check-5 anchors, verified against the 5.1.207 backing dist/index.js. */
const EXPECTED_ANCHORS: ReadonlyArray<Anchor> = [
  { line: 9594, text: "function isInsideTmuxEnvironment(environment) {" },
  { line: 9634, text: "async function isServerRunning(serverUrl, options = {}) {" },
  { line: 9646, text: 'const healthUrl = new URL("/global/health", serverUrl).toString();' },
  {
    line: 9657,
    text: "if (response?.ok || response?.status === 401 || response?.status === 403) {",
  },
  { line: 9756, text: "const serverRunning = await deps.isServerRunning(serverUrl);" },
  { line: 9761, text: "const tmux = await deps.getTmuxPath();" },
  { line: 10431, text: "async function findVerifiedTmuxPath() {" },
  { line: 10437, text: 'const verifyProc = spawn([path, "-V"], {' },
  { line: 10443, text: "if (verifyExitCode !== 0) {" },
  { line: 146896, text: "enabled: z55.boolean().default(false)," },
  { line: 219566, text: "function resolveServerUrl(rawServerUrl, env, log) {" },
  {
    line: 219576,
    text: 'log("[tmux-session-manager] ctx.serverUrl has port 0; falling back. "',
  },
];

/** Compares two anchor tables by (line, text) PAIR, not by membership. */
function diffAnchors(
  actual: ReadonlyArray<Anchor>,
  expected: ReadonlyArray<Anchor>,
): string[] {
  const problems: string[] = [];
  if (actual.length !== expected.length) {
    problems.push(`row count ${actual.length}, expected ${expected.length}`);
  }
  const byLine = new Map(expected.map((a) => [a.line, a.text]));
  for (const a of actual) {
    const want = byLine.get(a.line);
    if (want === undefined) {
      problems.push(`L${a.line} is not a contracted anchor (text \`${a.text}\`)`);
    } else if (want !== a.text) {
      problems.push(
        `L${a.line} text \`${a.text}\` but the contract pairs it with \`${want}\``,
      );
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------

describe("the anchor parser is not vacuous", () => {
  test("it finds exactly the 12 contracted rows in the shipped script", () => {
    expect(shippedAnchors.length).toBe(EXPECTED_ANCHORS.length);
  });

  test("it rejects a PERMUTED table, which is the defect the old file missed", () => {
    // Swap the text of the last two rows against each other. Both line numbers
    // are still present, and every individual line number and every individual
    // text string still appears somewhere in the table -- so the old
    // substring-membership assertions all pass. The pair comparison must not.
    const permuted = [...EXPECTED_ANCHORS];
    const a = permuted[8] as Anchor;
    const b = permuted[9] as Anchor;
    permuted[8] = { line: a.line, text: b.text };
    permuted[9] = { line: b.line, text: a.text };

    // Precondition: the old, weak assertions genuinely cannot see this.
    expect(permuted.some((x) => x.line === a.line)).toBe(true);
    expect(permuted.some((x) => x.text === b.text)).toBe(true);

    expect(diffAnchors(permuted, EXPECTED_ANCHORS).length).toBeGreaterThan(0);
  });

  test("it accepts the unmodified table", () => {
    expect(diffAnchors(EXPECTED_ANCHORS, EXPECTED_ANCHORS)).toEqual([]);
  });
});

describe("bridge-doctor check-5 anchors match the contract as PAIRS", () => {
  test("every Line keeps the Text the contract pairs it with", () => {
    // The offending values are IN the expected value, so a failure names them.
    expect(diffAnchors(shippedAnchors, EXPECTED_ANCHORS)).toEqual([]);
  });

  test("the anchor line numbers are all distinct", () => {
    const lines = shippedAnchors.map((a) => a.line);
    expect({ lines, unique: new Set(lines).size }).toEqual({
      lines,
      unique: lines.length,
    });
  });

  test("no stale 5.1.18-era anchor survives", () => {
    // The 5.1.18 citations were: 8227 / 8267 / 8279 / 8385 / 8390 / 9071 /
    // 9077 / 9083 / 26719 / 150702 / 150712, and `z48.boolean()`. Any of these
    // reappearing as an ANCHOR LINE is a regression, whatever the text says.
    const staleLines = [
      8227, 8267, 8279, 8385, 8390, 9071, 9077, 9083, 26719, 150702, 150712,
    ];
    const found = shippedAnchors
      .map((a) => a.line)
      .filter((n) => staleLines.includes(n));
    expect({ staleAnchorLinesStillPresent: found }).toEqual({
      staleAnchorLinesStillPresent: [],
    });

    for (const stale of [
      "z48.boolean().default(false)",
      "index.js:150704",
      "index.js:150712",
      "index.js:26719",
      "index.js:8267-8294",
      "index.js:8391",
      "index.js:8387",
    ]) {
      expect({ stale, found: doctor.includes(stale) }).toEqual({
        stale,
        found: false,
      });
    }
  });

  test("no superseded 5.1.30/5.1.33-era anchor or citation survives", () => {
    // The 5.1.30 anchors were 27005 / 156115 / 156125 and the 5.1.33 anchors
    // were 8234 / 8274 / 8286 / 8392 / 8397 / 9078 / 9084 / 9090 / 27010 /
    // 156364 / 156374. Every one moved in the installed 5.1.35 bundle, so any
    // of these reappearing as an ANCHOR LINE means the refresh is incomplete.
    const staleLines = [
      8234, 8274, 8286, 8392, 8397, 9078, 9084, 9090, 27005, 27010, 156115,
      156125, 156364, 156374,
    ];
    const found = shippedAnchors
      .map((a) => a.line)
      .filter((n) => staleLines.includes(n));
    expect({ staleAnchorLinesStillPresent: found }).toEqual({
      staleAnchorLinesStillPresent: [],
    });

    for (const stale of [
      "index.js:27005",
      "index.js:27010",
      "index.js:156115",
      "index.js:156117",
      "index.js:156125",
      "index.js:156364",
      "index.js:156366",
      "index.js:156374",
      "index.js:9078-9099",
      "index.js:8274-8315",
      "index.js:156364-156387",
      "index.js:21410-21426",
      "index.js:21412-21428",
      "index.js:26288-26302",
      "index.js:26293-26307",
    ]) {
      expect({ stale, found: doctor.includes(stale) }).toEqual({
        stale,
        found: false,
      });
    }
  });

  test("no superseded 5.1.35-era anchor or citation survives", () => {
    // The 5.1.35 anchors were 8231 / 8271 / 8283 / 8399 / 8404 / 27072 /
    // 156456 / 156466; 9079 / 9085 / 9091 did NOT move in the installed 5.1.43
    // bundle and are therefore not stale. Any of the eight reappearing as an
    // ANCHOR LINE means the refresh is incomplete.
    const staleLines = [8231, 8271, 8283, 8399, 8404, 27072, 156456, 156466];
    const found = shippedAnchors
      .map((a) => a.line)
      .filter((n) => staleLines.includes(n));
    expect({ staleAnchorLinesStillPresent: found }).toEqual({
      staleAnchorLinesStillPresent: [],
    });

    for (const stale of [
      "index.js:8231",
      "index.js:8271",
      "index.js:8283",
      "index.js:8399",
      "index.js:8404",
      "index.js:27072",
      "index.js:156456",
      "index.js:156466",
      "index.js:27071",
      "index.js:156458",
      "index.js:8271-8312",
      "index.js:156456-156479",
      "index.js:21414-21430",
      "index.js:26355-26369",
      "index.js:8401",
      "index.js:8406",
    ]) {
      expect({ stale, found: doctor.includes(stale) }).toEqual({
        stale,
        found: false,
      });
    }
  });

  test("no superseded 5.1.79-era anchor or citation survives", () => {
    const staleLines = [
      8295, 8335, 8347, 8457, 8462, 9132, 9138, 9144, 100265, 171289, 171299,
    ];
    const found = shippedAnchors
      .map((a) => a.line)
      .filter((n) => staleLines.includes(n));
    expect({ staleAnchorLinesStillPresent: found }).toEqual({
      staleAnchorLinesStillPresent: [],
    });
    for (const stale of [
      "index.js:8295",
      "index.js:8335-8376",
      "index.js:8458",
      "index.js:8463",
      "index.js:9132-9153",
      "index.js:171289-171312",
      "index.js:171291",
      "index.js:171299",
      "index.js:96250-96266",
      "index.js:99561-99575",
      "index.js:100265",
      "z53.boolean().default(false)",
    ]) {
      expect({ stale, found: doctor.includes(stale) }).toEqual({
        stale,
        found: false,
      });
    }
  });

  test("no superseded 5.1.203-era anchor or citation survives", () => {
    const staleLines = [146815, 219419, 219429];
    const found = shippedAnchors
      .map((a) => a.line)
      .filter((n) => staleLines.includes(n));
    expect({ staleAnchorLinesStillPresent: found }).toEqual({
      staleAnchorLinesStillPresent: [],
    });
    for (const stale of [
      "index.js:146815",
      "index.js:219421",
      "index.js:219429",
      "index.js:219419-219442",
      "index.js:142412-142438",
      "index.js:142541-142565",
      "index.js:142434",
      "index.js:142437",
    ]) {
      expect({ stale, found: doctor.includes(stale) }).toEqual({
        stale,
        found: false,
      });
    }
  });

  test("each GATE range starts on a line the anchors actually check", () => {
    // Only the three silent-failure gate ranges are covered by the check-5
    // anchor table. The config-resolution ranges (142493-142519, 142622-142646)
    // are deliberately NOT anchors -- they describe which file is read, not what
    // is at a line -- and they are verified by the isolated-home cases instead.
    const GATE_RANGES: ReadonlyArray<readonly [string, number]> = [
      ["10431-10452", 10431],
      ["9634-9675", 9634],
      ["219566-219589", 219566],
    ];
    for (const [span, start] of GATE_RANGES) {
      expect({
        span,
        cited: doctor.includes(`index.js:${span}`),
        startIsAnAnchorLine: shippedAnchors.some((a) => a.line === start),
      }).toEqual({ span, cited: true, startIsAnAnchorLine: true });
    }

    // And the config ranges are cited without being passed off as anchors.
    for (const span of ["142493-142519", "142622-142646"]) {
      expect({
        span,
        cited: doctor.includes(`index.js:${span}`),
        wronglyClaimedAsAnchor: shippedAnchors.some((a) =>
          doctor.includes(`index.js:${span}`) && a.line === Number(span.split("-")[0]),
        ),
      }).toEqual({ span, cited: true, wronglyClaimedAsAnchor: false });
    }
  });
});

describe("bridge-doctor frozen version", () => {
  test("defaults to the contracted version, read from pins.json", () => {
    expect(CONTRACTED_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(doctor).toContain(`$FrozenOmoVersion = '${CONTRACTED_VERSION}'`);
  });

  test("the pin this file reads is the one the contract checker reads", () => {
    // If pins.json ever stops carrying omo.verifiedAgainst, this file would
    // silently start comparing against `undefined`.
    expect(pins.omo.verifiedAgainst).toBe("5.1.207");
    expect(pins.omo.bundleGlob).toContain("oh-my-openagent");
    expect(pins.omo.bundleGlob).toContain("oh-my-opencode/dist/index.js");
  });

  test("equivalent set no longer cites never-installed 5.1.17", () => {
    expect(doctor).toContain("$KnownEquivalentOmoVersions = @()");
    expect(doctor).not.toContain("@('5.1.17'");
    expect(doctor).not.toContain("known_equivalent_versions=5.1.17");
  });
});

describe("Write-* calls parenthesise every concatenation", () => {
  // PowerShell's COMMAND mode does not treat `+` as an operator between two
  // bare arguments: `Write-Cause -Text 'a' + $b` passes FOUR arguments
  // ('a', '+', $b, ...). Write-Cause declares one parameter, so the surplus
  // lands in $args and vanishes with no error. Confirmed on Windows PowerShell
  // 5.1, where the shipped line printed "CAUSE the contract is frozen against "
  // and dropped 5.1.30 -- the single value the sentence exists to name.
  const UNPARENTHESISED = /-(?:Text|Prefix|Name|Detail|Reason)\s+(?:'[^']*'|"[^"]*")\s*\+/;

  test("the doctor has no unparenthesized concatenation call site", () => {
    const offenders: string[] = [];
    doctor.split(/\r?\n/).forEach((line, index) => {
      // A full-line comment documents the bug; it does not execute.
      if (/^\s*#/.test(line)) return;
      if (UNPARENTHESISED.test(line)) offenders.push(`${index + 1}: ${line.trim()}`);
    });
    expect({ offenders }).toEqual({ offenders: [] });
  });

  test("the frozen version is named by the message that must name it", () => {
    // The specific sentence the baseline lost. Asserted by content, so a
    // reworded-but-still-correct message does not fail; a dropped value does.
    expect(doctor).toContain(
      "Write-Cause -Text ('the contract is frozen against ' + $FrozenOmoVersion + ', whose line numbers this check')",
    );
  });

  test("the detector is not vacuous: it fires on the original defect", () => {
    expect(
      UNPARENTHESISED.test(
        "Write-Cause -Text 'the contract is frozen against ' + $FrozenOmoVersion + ', x'",
      ),
    ).toBe(true);
    expect(
      UNPARENTHESISED.test(
        "Write-Cause -Text ('the contract is frozen against ' + $FrozenOmoVersion + ', x')",
      ),
    ).toBe(false);
  });

  test("the harness parenthesises too", () => {
    const offenders: string[] = [];
    harness.split(/\r?\n/).forEach((line, index) => {
      if (/^\s*#/.test(line)) return;
      if (UNPARENTHESISED.test(line)) offenders.push(`${index + 1}: ${line.trim()}`);
    });
    expect({ offenders }).toEqual({ offenders: [] });
  });
});

describe("bridge-doctor PATH shadow detection excludes its own bin dir", () => {
  // Measured in the native baseline on a correctly installed host:
  //   bin_dir=C:\Users\Daniel\AppData\Local\omo-psmux-bridge\bin
  //   WARN  another bridge bin directory is on the PATH:
  //         C:\Users\Daniel\AppData\Local\omo-psmux-bridge\bin
  // The warning named the doctor's own directory. A false WARN on a healthy
  // machine teaches the reader to ignore WARNs.
  test("the loop skips an entry that IS $BinDir", () => {
    expect(doctor).toContain("$isOwnBinDir = Get-SamePath $e $BinDir");
    expect(doctor).toContain(
      "if ((-not $isOwnBinDir) -and (Test-BridgeBinEntry $e)",
    );
  });

  test("a repeated shadow directory is still reported only once", () => {
    expect(doctor).toContain("$shadowsSeen = @()");
    expect(doctor).toContain("$shadowsSeen -notcontains (Get-NormalizedPath $e)");
  });
});

describe("bridge-doctor check 5 can be pointed at a scratch package tree", () => {
  // Check 5 is the only check that reads someone else's installed state. Without
  // a seam it can only be exercised against the live package cache, which means
  // "test the drift detector" and "do not disturb the live install" cannot both
  // hold. Same rationale -ConfigPath already documents for check 4.
  test("-PackageRoot exists and defaults to the live cache", () => {
    expect(doctor).toContain("[string] $PackageRoot,");
    expect(doctor).toContain(
      "$pkgRoot = Join-Path $env:USERPROFILE '.cache\\opencode\\packages'",
    );
  });

  test("the override is a read, and cannot make a drifted bundle pass", () => {
    // The comparison is against the bytes actually found at the cited line, so
    // pointing at a different tree changes WHICH bundle is checked, never
    // WHETHER it passes.
    expect(doctor).toContain(
      ".StartsWith($a.Text, [System.StringComparison]::Ordinal)",
    );
    expect(doctor).not.toContain("if ($PackageRoot -ne '') { $anchorHits = $anchors.Count }");
  });

  test("check 5 resolves the backing oh-my-opencode package instead of the alias dist", () => {
    expect(doctor).toContain("$nestedBacking = Join-Path $aliasDir 'node_modules\\oh-my-opencode'");
    expect(doctor).toContain("$aliasModulesDir = Split-Path $aliasDir -Parent");
    expect(doctor).toContain("$hoistedBacking = Join-Path $aliasModulesDir 'oh-my-opencode'");
    expect(doctor).toContain("$backingChoice = 'hoisted'");
    expect(doctor).not.toContain("Test-Path -LiteralPath $nestedBacking -PathType Container");
    expect(doctor).not.toContain("Test-Path -LiteralPath $hoistedBacking -PathType Container");
    expect(doctor).toContain("$indexPath = Join-Path $backingDir 'dist\\index.js'");
    expect(doctor).toContain("$installedVersion = $backingVersion");
    expect(doctor).not.toContain("$indexPath = Join-Path (Split-Path $pkgPath -Parent) 'dist\\index.js'");
    expect(doctor).toContain("$declaredDependency = Get-OmoDependencySpec -Manifest $selectedAliasManifest");
    expect(doctor).toContain("alias_manifest=");
    expect(doctor).toContain("declared_dependency=");
    expect(doctor).toContain("dependency_resolution=");
    expect(doctor).toContain("cache_scope=cached package evidence only; this does not prove which plugin OpenCode loaded");
  });

  test("check 5 rejects missing or mismatched split manifests and redacts drifted lines", () => {
    expect(doctor).toContain("selected alias manifest name is");
    expect(doctor).toContain("backing manifest name is");
    expect(doctor).toContain("alias manifest does not declare dependencies[\"oh-my-opencode\"]");
    expect(doctor).toContain("does not match backing version");
    expect(doctor).toContain("drifted: expected `' + $a.Text + '`')");
    expect(doctor).not.toContain("drifted: expected `' + $a.Text + '`, found `");
    expect(doctor).toContain("frozen_line_anchors_resolved=0/' + $anchors.Count");
  });
});

describe("bridge-doctor check 3 matches the 5.1.207 health gate", () => {
  test("accepts 2xx, 401, and 403 without changing the resolution verdict", () => {
    expect(doctor).toContain(
      "($healthStatus -ge 200 -and $healthStatus -lt 300) -or $healthStatus -eq 401 -or $healthStatus -eq 403",
    );
    expect(doctor).toContain("accepts 2xx, 401, or 403");
    expect(doctor).not.toContain("accepts only `response.ok`");
    expect(doctor).toContain("index.js:219568");
  });
});

describe("bridge-doctor launcher", () => {
  test("still propagates the doctor exit code unchanged", () => {
    expect(launcher).toContain("BRIDGE_DOCTOR_EXIT=%ERRORLEVEL%");
    expect(launcher).toContain("exit /b %BRIDGE_DOCTOR_EXIT%");
  });
});

describe("bridge-doctor gate-4 JSONC converter", () => {
  // Parent reproduced gate 4 UNPARSEABLE on a live .omo/omo.jsonc holding four
  // trailing commas, which are legal JSONC that PS5.1 ConvertFrom-Json rejects
  // raw. Check 4 must convert through a trailing-comma-aware pass first.
  test("check 4 converts through a named trailing-comma-aware converter", () => {
    expect(doctor).toContain("function ConvertTo-PlainJsonText {");
    expect(doctor).toContain("$stripped = ConvertTo-PlainJsonText $raw");
    expect(doctor).toContain(
      "if ($next -eq '}' -or $next -eq ']') { continue }",
    );
  });

  test("the old comment-only stripper is gone", () => {
    expect(doctor).not.toContain("function Remove-JsoncComments {");
    expect(doctor).not.toContain("Remove-JsoncComments $raw");
  });

  test("parse failures withhold content: stable class, never the message", () => {
    // PS5.1 ConvertFrom-Json embeds the offending raw JSON in
    // Exception.Message, so the old `$parseError = ... Exception.Message`
    // echoed file contents -- possibly secrets -- to the screen.
    expect(doctor).toContain("parse-failed type=");
    expect(doctor).toContain("content withheld");
    expect(doctor).not.toContain(
      "$parseError = As-AsciiLine -Text $_.Exception.Message -Max 160",
    );
  });
});

describe("trailing-comma fixture is not vacuous", () => {
  const FIXTURE = `${ROOT}scripts/windows/harness/fixtures/omo-tmux-on-trailing-commas.jsonc`;
  const fixture = readFileSync(FIXTURE, "latin1");

  test("it enables tmux and carries the four trailing commas", () => {
    expect(fixture).toContain('"enabled": true');
    expect(fixture).toContain('"tiled",\n      ],');
    expect(fixture).toContain("      ],\n    },");
    expect(fixture).toContain("    },\n  },\n}");
  });

  test("its hostile strings would punish a naive stripper", () => {
    expect(fixture).toContain('"notes": "a string with ,} and ,] inside, plus // slashes"');
    expect(fixture).toContain("https://example.com/omo-schema.json");
    expect(fixture).toContain("/* block comment");
  });

  test("it is genuinely not plain JSON, so case M exercises the converter", () => {
    expect(() => JSON.parse(fixture)).toThrow();
  });
});

describe("doctor harness JSONC regression cases", () => {
  test("cases M and N exist with the right gates", () => {
    expect(harness).toContain("M-trailingcommas");
    expect(harness).toContain("N-malformedsecret");
    expect(harness).toContain("fixtures\\omo-tmux-on-trailing-commas.jsonc");
    expect(harness).toContain("HARNESS-SENTINEL-");
  });

  test("split-package and auth-challenge cases exist", () => {
    expect(harness).toContain("New-SyntheticAlias");
    expect(harness).toContain("oh-my-opencode\\dist\\index.js");
    expect(harness).toContain("O-missing-backing");
    expect(harness).toContain("P-wrong-backing");
    expect(harness).toContain("Q-health-");
    expect(harness).toContain("frozen_line_anchors_resolved=0/12");
    expect(harness).toContain("frozen_line_anchors_resolved=11/12");
    expect(harness).toContain("installed_version=0\\.0\\.2");
    expect(harness).not.toContain("frozen_line_anchors_resolved=11/11");
    expect(harness).not.toContain("accepts only `response.ok`");
  });

  test("case N asserts the sentinel is absent from both streams", () => {
    expect(harness).toContain("the sentinel is ABSENT from stdout");
    expect(harness).toContain("the sentinel is ABSENT from stderr");
  });

  test("case J requires the real contracted bundle to pass without adapting its expected exit", () => {
    const realCase = /-Name 'J-real-anchors'[^\n]*-ExpectExit ([^\r\n]+)/.exec(harness);
    expect(realCase?.[1]).toBe("0");
    expect(harness).toContain("verdict_basis=version-equality");
  });
});

describe("doctor harness portability", () => {
  test("takes its paths as parameters with environment-derived defaults", () => {
    expect(harness.startsWith("param(")).toBe(true);
    for (const name of [
      "$BridgeBin",
      "$HarnessDir",
      "$WorkDir",
      "$NodeExe",
      "$LiveConfigPath",
      "$LiveDataDir",
    ]) {
      expect(harness).toContain(name);
    }
  });

  test("no machine-specific path or pinned shim identity survives", () => {
    for (const stale of [
      "C:\\opencode-t13",
      "C:\\Users\\Daniel",
      "9EA5E733FD78F4EA966A85A5CF062D1113C644FEFF80AD3B3084574c2BA2A858",
      "bytes=86110208",
      "omo_t13",
      "t13s",
    ]) {
      expect({ stale, found: harness.includes(stale) }).toEqual({
        stale,
        found: false,
      });
    }
  });

  test("the core cases own their fixtures instead of waiting on live state", () => {
    // The old harness SKIPPED the happy case whenever no opencode loopback
    // port happened to be listening, which is the normal state of a machine
    // that is not currently running a server -- so the most important case was
    // usually the one that never ran. The harness now starts its own HTTP
    // fixture, builds its own bin dir, and owns its own package tree.
    expect(harness).toContain("health-fixture-port.txt");
    expect(harness).toContain("stale-fixture-data");
    expect(harness).toContain("fxprobe__stale.port");
  });
});

// ---------------------------------------------------------------------------
// Byte invariants. The maintainer's console codepage is BIG5 and every one of
// these scripts writes through [Console]::Out.WriteLine, so a non-ASCII byte is
// mangled or dropped on exactly the host that runs them.

describe("doctor file byte invariants", () => {
  test("the .ps1 is pure ASCII", () => {
    const offenders: string[] = [];
    doctorBytes.forEach((byte, index) => {
      if (byte > 127) offenders.push(`0x${byte.toString(16)}@${index}`);
    });
    expect({ offenders: offenders.slice(0, 5) }).toEqual({ offenders: [] });
  });

  test("the .ps1 uses LF only, so no CR is smuggled into a here-line", () => {
    expect(doctorBytes.includes(0x0d)).toBe(false);
  });

  test("the .cmd launcher stays CRLF, with no bare LF", () => {
    const bytes = readFileSync(LAUNCHER);
    let lf = 0;
    let crlf = 0;
    for (let i = 0; i < bytes.length; i += 1) {
      if (bytes[i] === 0x0a) {
        lf += 1;
        if (i > 0 && bytes[i - 1] === 0x0d) crlf += 1;
      }
    }
    expect({ bareLF: lf - crlf, lines: lf }).toEqual({ bareLF: 0, lines: lf });
    expect(lf).toBeGreaterThan(0);
  });
});
