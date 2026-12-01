#!/usr/bin/env node
/**
 * PostToolUse Hook: TypeScript check after editing .ts/.tsx files
 *
 * Cross-platform (Windows, macOS, Linux)
 *
 * Runs after Write/Edit/MultiEdit on TypeScript files (the matcher lives in the
 * project's settings.json, see templates/settings/*.json). Walks up from the file's
 * directory to find the nearest tsconfig.json, then runs tsc --noEmit and reports
 * only errors in the edited file.
 *
 * Output channel (TASK-ORC-FIRSTPASS-001): errors go to the model as PostToolUse
 * `hookSpecificOutput.additionalContext` on stdout — at most MAX_ERRORS entries of
 * `file:line:col TScode message` (lib/typecheck-report.js). The earlier `console.error`
 * + exit 0 never reached the model, only the terminal. No errors = stdin passes through.
 *
 * Timeout (`TYPECHECK_TIMEOUT_MS`, default 90 s): a timed-out tsc is reported as "no result", never as clean
 * (it used to be 30 s and silent: juz-ide-api needs 45-50 s, so the hook never said anything there).
 * Besides the edited file it reports errors in OTHER files that were not red in the previous complete run.
 *
 * Two brakes on cost (K107, TASK-KAIZEN-002). The original version ran a full
 * `tsc --noEmit` over the WHOLE project on every single `.ts` edit — on a large
 * monorepo that is tens of seconds of CPU per one-line change, repeated for every
 * file an implementer touches in a row:
 *
 *   1. `--incremental` with a `.tsbuildinfo` under `.claude/run-state/`, so the
 *      second and later runs re-check only what actually changed. TypeScript
 *      before 5.6 refuses `--incremental` next to `--noEmit` (TS5074); the hook
 *      detects that, records it in the marker and stops paying for the retry.
 *   2. A per-directory cooldown (`TYPECHECK_COOLDOWN_MS`, default 120 s). Inside
 *      the window the hook is SILENT for that tsconfig root — editing six files of
 *      one feature triggers one typecheck, not six. State lives in
 *      `.claude/run-state/typecheck-<hash>.json` (gitignored), see
 *      `lib/typecheck-cooldown.js`.
 *
 * `TYPECHECK_MODE=off` disables the hook entirely. Findings are always advisory:
 * this hook passes stdin through and exits 0 no matter what happens.
 */

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { readStdinJsonWithRaw } = require("./lib/utils");
const cooldown = require("./lib/typecheck-cooldown");
const report = require("./lib/typecheck-report");

/**
 * Runs tsc and returns its combined output ('' means clean).
 * `incremental: false` is the fallback for TypeScript < 5.6, which rejects
 * `--incremental` alongside `--noEmit`.
 */
function timeoutMs() {
  const raw = Number(process.env.TYPECHECK_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : 90000;
}

function runTsc(projectDir, { incremental }) {
  const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
  // --no-install: never fetch TypeScript from the network mid-edit. A project without a
  // local tsc has no typecheck to run; downloading one behind the user's back would turn
  // a 200 ms hook into a multi-second stall on the first edit in every fresh checkout.
  const args = ["--no-install", "tsc", "--noEmit", "--pretty", "false"];
  if (incremental) {
    args.push("--incremental", "--tsBuildInfoFile", cooldown.buildInfoPath(projectDir));
  }
  try {
    execFileSync(npxBin, args, {
      cwd: projectDir,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
      timeout: timeoutMs(),
    });
    return { output: "", timedOut: false };
  } catch (err) {
    // execFileSync kills the child on timeout (err.code ETIMEDOUT / signal SIGTERM) and the partial
    // stdout is NOT a verdict. Before 2026-12-01 this returned "" = "clean", so a project whose tsc takes
    // longer than the limit (juz-ide-api: 45-50 s, measured) never got a single typecheck message.
    const timedOut = err.code === "ETIMEDOUT" || err.signal === "SIGTERM";
    return { output: timedOut ? "" : (err.stdout || "") + (err.stderr || ""), timedOut };
  }
}

/** TS5074/TS5069: `--incremental` is not accepted next to `--noEmit` on this compiler. */
function rejectsIncremental(output) {
  return /TS5074|TS5069|cannot be specified with option '(?:noEmit|incremental)'/i.test(output);
}

async function main() {
  const { raw, parsed: input } = await readStdinJsonWithRaw();

  try {
    if (process.env.TYPECHECK_MODE === "off") {
      process.stdout.write(raw);
      process.exit(0);
    }

    const filePath = input.tool_input?.file_path;

    if (filePath && /\.(ts|tsx)$/.test(filePath)) {
      const resolvedPath = path.resolve(filePath);
      if (!fs.existsSync(resolvedPath)) {
        process.stdout.write(raw);
        process.exit(0);
      }
      // Find nearest tsconfig.json by walking up (max 20 levels to prevent infinite loop)
      let dir = path.dirname(resolvedPath);
      const root = path.parse(dir).root;
      let depth = 0;

      while (dir !== root && depth < 20) {
        if (fs.existsSync(path.join(dir, "tsconfig.json"))) {
          break;
        }
        dir = path.dirname(dir);
        depth++;
      }

      if (fs.existsSync(path.join(dir, "tsconfig.json")) && !cooldown.inCooldown(dir)) {
        const marker = cooldown.readMarker(dir);
        const wantIncremental = marker.incremental_supported !== false;
        let run = runTsc(dir, { incremental: wantIncremental });

        if (!run.timedOut && wantIncremental && rejectsIncremental(run.output)) {
          cooldown.writeMarker(dir, { incremental_supported: false });
          run = runTsc(dir, { incremental: false });
        }

        cooldown.markRun(dir);
        let additionalContext = null;

        if (run.timedOut) {
          // A timeout is not "clean". Say so once per 10 minutes per root, otherwise stay quiet
          // (every later edit inside the cooldown would only repeat the same sentence).
          const last = Date.parse(marker.timeout_notified_at || "");
          if (!Number.isFinite(last) || Date.now() - last > 600000) {
            additionalContext = report.buildTimeoutContext(Math.round(timeoutMs() / 1000));
            cooldown.writeMarker(dir, { timeout_notified_at: new Date().toISOString() });
          }
        } else {
          // tsc paths are relative to its cwd (the tsconfig dir); errorsForFile compares
          // RESOLVED paths, so src/utils.ts and tests/utils.ts never get mixed up.
          const all = report.parseTscErrors(run.output);
          const fileErrors = report.errorsForFile(all, dir, resolvedPath);
          const others = report.newErrorsElsewhere(all, dir, resolvedPath, marker.error_keys);
          const relFile = path.relative(dir, resolvedPath).split(path.sep).join("/");
          additionalContext = report.buildContext(fileErrors, relFile, others, dir);
          // Remember what is red NOW, so the next run can tell a new break from old debt.
          cooldown.writeMarker(dir, { error_keys: report.keysOf(dir, all) });
        }

        if (additionalContext) {
          // PostToolUse + exit 0: stderr never reaches the model (verified 2026-10-29);
          // `additionalContext` on stdout does. Stdout must then be this JSON ONLY, so the
          // raw stdin pass-through below is skipped.
          process.stdout.write(
            JSON.stringify({
              hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext },
            }),
          );
          process.exit(0);
        }
      }
    }
  } catch {
    // Invalid input — pass through
  }

  process.stdout.write(raw);
  process.exit(0);
}

main();
