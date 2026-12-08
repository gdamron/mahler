import { existsSync, readdirSync, realpathSync, rmSync, rmdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, relative, resolve } from "node:path";
import { type Flags, workspaceFlag } from "../args.js";
import { issuePaths, loadConfig } from "../config.js";
import { recordEvent } from "../events.js";
import { gitCommonDir, readGit } from "../repos.js";
import type { Finding } from "../types.js";
import { listDirectories } from "../util.js";

/**
 * Remove an issue's worktrees once its work is merged, so finished issues stop
 * costing disk, CPU, and Spotlight indexing. Issue branches and the issue
 * brief stay. Tester worktrees under `tests/` go too, with their local
 * branches: a tester's suite never joins the issue branch (the tests worth
 * keeping were promoted into it), so the branch is deleted whether or not
 * anything contains it, and its tip is printed for recovery. A worktree with
 * uncommitted or untracked changes is kept: only the human may discard work.
 * A tester branch's remote copy is deleted only with `--remote`, and only
 * when it is the tester's own branch: the same name as the local branch, and
 * named for the issue. A branch named for no issue, or a long-lived one
 * (`main`, the remote's default, a release branch), is never deleted, locally
 * or on a remote, whatever it tracks. The issue's `reports/` dir (sub-agents'
 * report files, working copies of what `HANDOFF.md` records) goes once every
 * worktree is gone.
 */
export function cleanup(identifier: string, flags: Flags): void {
  const workspace = workspaceFlag(flags);
  const dryRun = flags["dry-run"] === true;
  const remote = flags.remote === true;
  const config = loadConfig(workspace);
  const { worktreeRoot } = issuePaths(workspace, config, identifier);
  const reposDir = resolve(worktreeRoot, "repos");
  const testsDir = resolve(worktreeRoot, "tests");
  const reportsDir = resolve(worktreeRoot, "reports");
  const issueDirs = listDirectories(reposDir).map((dir) => resolve(reposDir, dir));
  // Testers first: their branches are merged into the issue branches, which
  // the issue worktrees still have checked out.
  const findings = [
    ...listDirectories(testsDir).map((dir) =>
      cleanupWorktree(workspace, resolve(testsDir, dir), dryRun, { remote, identifier }),
    ),
    ...issueDirs.map((dir) => cleanupWorktree(workspace, dir, dryRun)),
  ];
  if (findings.length === 0) {
    findings.push({
      level: "info",
      message: `no worktrees under ${relative(workspace, reposDir)} or ${relative(workspace, testsDir)}`,
    });
  }
  const reports = reportFiles(reportsDir);
  if (reports > 0) {
    const label = `${relative(workspace, reportsDir)}: ${reports} sub-agent report file(s)`;
    if (dryRun) {
      findings.push({ level: "info", message: `${label} would be removed` });
    } else if (findings.some((finding) => finding.level === "error")) {
      findings.push({ level: "info", message: `${label} kept, with the worktree(s) kept above` });
    } else {
      rmSync(reportsDir, { recursive: true, force: true });
      findings.push({ level: "ok", message: `${label} removed` });
    }
  }
  if (!dryRun) {
    const kept = findings.filter((finding) => finding.level === "error").length;
    // Only an issue that has a brief gets a log: cleanup of a mistyped name records nothing.
    if (existsSync(issuePaths(workspace, config, identifier).meta)) {
      recordEvent(workspace, config, identifier, "cleanup", { worktrees: issueDirs.length, kept });
    }
    removeIfEmpty(reposDir);
    removeIfEmpty(testsDir);
    removeIfEmpty(reportsDir);
    removeIfEmpty(worktreeRoot);
  }
  for (const finding of findings) {
    console.log(`${finding.level.padEnd(5)}${finding.message}`);
  }
  if (findings.some((finding) => finding.level === "error")) process.exitCode = 1;
}

/** How many files the issue's `reports/` dir holds, at any depth. */
function reportFiles(dir: string): number {
  if (!existsSync(dir)) return 0;
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).length;
}

/**
 * Remove one worktree. `tester` marks a tester worktree: its local branch is
 * then deleted, and its remote branch too when `tester.remote` is set.
 */
function cleanupWorktree(
  workspace: string,
  dir: string,
  dryRun: boolean,
  tester?: { remote: boolean; identifier: string },
): Finding {
  const label = relative(workspace, dir);
  const common = gitCommonDir(dir);
  if (!common) {
    return { level: "warn", message: `${label}: not a git worktree; left in place` };
  }
  // A linked worktree has its own git dir under the common one; a main
  // checkout's git dir is the common dir (even with --separate-git-dir).
  const gitDir = readGit(dir, ["rev-parse", "--absolute-git-dir"]);
  if (!gitDir || realpathSync(gitDir) === common) {
    return { level: "warn", message: `${label}: a main checkout, not a worktree; left in place` };
  }
  // Ask for untracked files explicitly: with `status.showUntrackedFiles=no`,
  // plain status reports clean and `git worktree remove` deletes them.
  if (readGit(dir, ["status", "--porcelain", "--untracked-files=all"])) {
    return {
      level: "error",
      message: `${label}: has uncommitted or untracked changes; kept — commit, push, or ask the human before discarding`,
    };
  }
  const branch = readGit(dir, ["branch", "--show-current"]);
  // Removing a worktree drops its HEAD reflog, so commits only a detached
  // HEAD reaches would become unreachable and eligible for garbage collection.
  if (!branch && readGit(dir, ["rev-list", "-n", "1", "HEAD", "--not", "--branches", "--tags", "--remotes"])) {
    return {
      level: "error",
      message: `${label}: detached HEAD has commits on no branch, tag, or remote; kept — create a branch for them or ask the human before discarding`,
    };
  }
  // Tester branches stay local by design, so "on no remote" is only news for
  // an issue branch.
  const unpushed = branch && !tester
    ? readGit(dir, ["log", "--oneline", branch, "--not", "--remotes"])
    : "";
  // A tester branch is deleted only when it is the tester's own: one named
  // for no issue, or a long-lived one, stays, so a worktree that ended up on
  // `main` never costs the human their main branch.
  const keepLocal = branch && tester ? undeletable(branch, tester.identifier, protectedNames(dir)) : undefined;
  const tracked = branch && tester && !keepLocal ? testerUpstream(dir, branch) : undefined;
  // The remote branch goes only when it is the local branch pushed under the
  // same name: a branch cut from `origin/main` tracks `main`, which is not the
  // tester's to delete.
  const keepRemote = tracked
    ? tracked.branch !== branch
      ? `it tracks ${tracked.label}, not its own pushed branch`
      : undeletable(tracked.branch, tester!.identifier, protectedNames(dir, tracked.remote))
    : undefined;
  const upstream = keepRemote ? undefined : tracked;
  const tip = branch && tester ? readGit(dir, ["rev-parse", "--short=12", "HEAD"]) : "";
  const remoteWord = keepRemote
    ? `; its upstream ${tracked!.label} is never deleted (${keepRemote})`
    : upstream
      ? tester?.remote
        ? ` and ${upstream.label}`
        : `; its remote branch ${upstream.label} is left (pass --remote to delete it)`
      : "";
  const note = !branch
    ? ""
    : keepLocal
      ? ` (branch ${branch} kept: ${keepLocal})`
      : tester
        ? ` (branch ${branch}${tester.remote && upstream ? remoteWord : ""} would be deleted${tester.remote && upstream ? "" : remoteWord})`
        : unpushed
          ? ` (branch ${branch} has commits on no remote; the branch is kept)`
          : ` (branch ${branch} kept)`;
  if (dryRun) {
    return { level: "info", message: `${label}: would remove${note}` };
  }
  // Address the repository by its common git dir: with --separate-git-dir,
  // that dir's parent is not necessarily a checkout.
  const result = spawnSync("git", ["--git-dir", common, "worktree", "remove", dir], {
    cwd: dirname(dir),
    encoding: "utf8",
  });
  if (result.status !== 0) {
    return { level: "error", message: `${label}: git worktree remove failed: ${result.stderr.trim()}` };
  }
  if (!tester || !branch || keepLocal) {
    // A tester branch kept for its name is left behind: say so. A long-lived
    // one was never the tester's to delete.
    const leftBehind = keepLocal !== undefined && !keepLocal.endsWith(LONG_LIVED_REASON);
    return { level: unpushed || leftBehind ? "warn" : "ok", message: `${label}: removed${note}` };
  }
  // -D, not -d: by design nothing contains a tester branch, least of all
  // after a squash merge. The tip is printed so the suite can be recovered
  // (`git branch <name> <tip>`) until git collects it.
  const deleted = spawnSync("git", ["--git-dir", common, "branch", "-D", branch], { encoding: "utf8" });
  if (deleted.status !== 0) {
    return {
      level: "warn",
      message: `${label}: removed (branch ${branch} could not be deleted: ${deleted.stderr.trim().split("\n")[0]}; kept)`,
    };
  }
  let remoteNote = remoteWord;
  if (upstream && tester.remote) {
    const pushed = spawnSync(
      "git", ["--git-dir", common, "push", "--quiet", upstream.remote, "--delete", upstream.branch],
      { encoding: "utf8" },
    );
    if (pushed.status !== 0) {
      return {
        level: "warn",
        message: `${label}: removed (branch ${branch} deleted, was at ${tip}; its remote branch ${upstream.label} could not be deleted: ${pushed.stderr.trim().split("\n")[0]})`,
      };
    }
    remoteNote = `; remote branch ${upstream.label} deleted`;
  }
  return { level: "ok", message: `${label}: removed (branch ${branch} deleted, was at ${tip}${remoteNote})` };
}

/** How `undeletable` ends its reason for a long-lived branch. */
const LONG_LIVED_REASON = "is a long-lived branch";

/** Long-lived branch names that cleanup never deletes, in any repository. */
const LONG_LIVED = new Set(["main", "master", "trunk", "dev", "develop", "development", "staging", "production", "gh-pages", "HEAD"]);

/**
 * Why `branch` must not be deleted, or undefined when it may: it must be
 * named for the issue, and not be long-lived (a fixed name, a `release/` or
 * `releases/` branch, or one of `extra`, such as the remote's default).
 */
export function undeletable(branch: string, identifier: string, extra: string[] = []): string | undefined {
  if (LONG_LIVED.has(branch) || extra.includes(branch) || /^releases?\//.test(branch)) {
    return `${branch} ${LONG_LIVED_REASON}`;
  }
  if (!namedFor(branch, identifier)) {
    return `${branch} is not named for ${identifier}`;
  }
  return undefined;
}

/**
 * Whether `branch` carries the issue's name as a whole word: `MAH-1` matches
 * `gonzo/mah-1-acceptance` but not `mah-10-acceptance`. A local task's
 * `local-` prefix is optional, since its branches carry the bare slug.
 */
function namedFor(branch: string, identifier: string): boolean {
  const lower = branch.toLowerCase();
  const id = identifier.toLowerCase();
  const names = id.startsWith("local-") ? [id, id.slice("local-".length)] : [id];
  return names.some((name) => {
    for (let at = lower.indexOf(name); at !== -1; at = lower.indexOf(name, at + 1)) {
      const before = lower[at - 1];
      const after = lower[at + name.length];
      if ((before === undefined || !/[a-z0-9]/.test(before)) && (after === undefined || !/[a-z0-9]/.test(after))) {
        return true;
      }
    }
    return false;
  });
}

/**
 * The default branches a repository names: `init.defaultBranch`, and with a
 * remote, the branch its `HEAD` points at.
 */
function protectedNames(dir: string, remote?: string): string[] {
  const names = [readGit(dir, ["config", "--get", "init.defaultBranch"])];
  if (remote) {
    const head = readGit(dir, ["symbolic-ref", "--quiet", `refs/remotes/${remote}/HEAD`]);
    const prefix = `refs/remotes/${remote}/`;
    if (head.startsWith(prefix)) names.push(head.slice(prefix.length));
  }
  return names.filter(Boolean);
}

/** A tester branch's configured upstream, when it tracks a branch on a remote. */
function testerUpstream(dir: string, branch: string): { remote: string; branch: string; label: string } | undefined {
  const remote = readGit(dir, ["config", "--get", `branch.${branch}.remote`]);
  const merge = readGit(dir, ["config", "--get", `branch.${branch}.merge`]);
  if (!remote || remote === "." || !merge) return undefined;
  const name = merge.replace(/^refs\/heads\//, "");
  return { remote, branch: name, label: `${remote}/${name}` };
}

function removeIfEmpty(dir: string): void {
  if (existsSync(dir) && readdirSync(dir).length === 0) rmdirSync(dir);
}
