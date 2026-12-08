#!/usr/bin/env node
import {
  type Args,
  type ArgSpec,
  parseArgs,
  required,
  UsageError,
  wantsHelp,
  workspaceFlag,
} from "./args.js";
import { capacity } from "./commands/capacity.js";
import { check } from "./commands/check.js";
import { cleanup } from "./commands/cleanup.js";
import { decide } from "./commands/decide.js";
import { doctor } from "./commands/doctor.js";
import { install } from "./commands/install.js";
import { knowledge, learn } from "./commands/knowledge.js";
import { acceptance } from "./commands/acceptance.js";
import { createIssue, createProject, createTask, handoff } from "./commands/issue.js";
import { printLinearTemplate } from "./commands/linear-template.js";
import { canUseSkill, printProfile } from "./commands/profile.js";
import { status } from "./commands/status.js";
import { mark, timings } from "./commands/timings.js";
import { mahlerVersion } from "./util.js";

interface Command extends ArgSpec {
  usage: string;
  summary: string;
  run: (args: Args) => void;
}

const workspace = { workspace: "string" } as const;

const commands: Record<string, Command> = {
  version: {
    usage: "mahler --version",
    summary: "Print the CLI version.",
    positionals: 0,
    flags: {},
    run: () => console.log(mahlerVersion()),
  },
  install: {
    usage:
      "mahler install <workspace> [--linear-assignee user[,user...]] [--linear-label label[,label...]]",
    summary: "Install or refresh Mahler in a product workspace.",
    positionals: 1,
    flags: { "linear-assignee": "string", "linear-label": "string" },
    run: (args) =>
      install(required(args.rest[0], "workspace path is required"), args.flags),
  },
  issue: {
    usage:
      "mahler issue <ISSUE> --workspace <path> --agent codex|claude [--linear-file issue.json | --title <title> [--description <text>]]",
    summary: "Create an issue's brief and worktree root.",
    positionals: 1,
    flags: {
      ...workspace,
      agent: "string",
      "linear-file": "string",
      title: "string",
      description: "string",
    },
    run: (args) =>
      createIssue(required(args.rest[0], "issue identifier is required"), args.flags),
  },
  task: {
    usage:
      "mahler task <slug> --workspace <path> --agent codex|claude (--task-file task.json | --title <title> [--description <text>]) [--risk low|medium|high]",
    summary: "Create a local task's brief (no Linear issue) as local-<slug>.",
    positionals: 1,
    flags: {
      ...workspace,
      agent: "string",
      "task-file": "string",
      title: "string",
      description: "string",
      risk: "string",
    },
    run: (args) =>
      createTask(required(args.rest[0], "task slug is required"), args.flags),
  },
  project: {
    usage:
      "mahler project <PROJECT> --workspace <path> --agent codex|claude --linear-file project.json",
    summary: "Pick a project's next issue and create its brief.",
    positionals: 1,
    flags: { ...workspace, agent: "string", "linear-file": "string" },
    run: (args) =>
      createProject(required(args.rest[0], "project name is required"), args.flags),
  },
  status: {
    usage: "mahler status --workspace <path>",
    summary: "Show the workspace's issues and worktrees.",
    positionals: 0,
    flags: workspace,
    run: (args) => status(workspaceFlag(args.flags)),
  },
  profile: {
    usage: "mahler profile <agent> --workspace <path>",
    summary: "Print an agent's active profile.",
    positionals: 1,
    flags: workspace,
    run: (args) =>
      printProfile(required(args.rest[0], "agent is required"), workspaceFlag(args.flags)),
  },
  can: {
    usage: "mahler can <agent> <skill> --workspace <path>",
    summary: "Exit 0 if the agent's profile allows the skill.",
    positionals: 2,
    flags: workspace,
    run: (args) =>
      canUseSkill(
        required(args.rest[0], "agent is required"),
        required(args.rest[1], "skill is required"),
        workspaceFlag(args.flags),
      ),
  },
  handoff: {
    usage: "mahler handoff <ISSUE> --workspace <path> --agent codex|claude",
    summary: "Print an issue's handoff.",
    positionals: 1,
    flags: { ...workspace, agent: "string" },
    run: (args) =>
      handoff(required(args.rest[0], "issue identifier is required"), args.flags),
  },
  decide: {
    usage:
      'mahler decide --rule <rule> --description "<one line>" --reason "<why>" [--issue <ISSUE>] [--agent codex|claude] [--slug <slug>] [--workspace <path>]',
    summary: "Record a deviation from a rule, and back it up when the ledger has a repo.",
    positionals: 0,
    flags: {
      ...workspace,
      rule: "string",
      description: "string",
      reason: "string",
      issue: "string",
      agent: "string",
      slug: "string",
    },
    run: (args) => decide(args.flags),
  },
  learn: {
    usage:
      'mahler learn --title "<claim>" --description "<one or two sentences>" [--tags a,b] [--repos r] [--paths glob,glob] [--body "<text>" | --body-file f] [--slug s] [--source ISSUE] [--workspace <path>]',
    summary: "Record a fact as a knowledge note.",
    positionals: 0,
    flags: {
      ...workspace,
      title: "string",
      description: "string",
      tags: "string",
      repos: "string",
      paths: "string",
      body: "string",
      "body-file": "string",
      slug: "string",
      source: "string",
    },
    run: (args) => learn(args.flags),
  },
  knowledge: {
    usage:
      "mahler knowledge index | search [terms...] [--paths file,file | --changed] [--repo r] [--limit n] | verify <slug> | sync | import <ledger-note> [--title t] [--description d] [--tags a,b] [--repos r] [--paths glob,glob] [--slug s] [--source ISSUE] [--archive] [--workspace <path>]",
    summary:
      "Rebuild the knowledge and ledger indexes, search notes by terms or changed files, mark a note verified today, sync the store and the ledger with their repos, or import a decisions ledger note as knowledge.",
    positionals: 50,
    flags: {
      ...workspace,
      paths: "string",
      changed: "boolean",
      repo: "string",
      limit: "string",
      title: "string",
      description: "string",
      tags: "string",
      repos: "string",
      slug: "string",
      source: "string",
      archive: "boolean",
    },
    run: (args) =>
      knowledge(
        required(args.rest[0], "action is required: index, search, verify, sync, or import"),
        args.rest.slice(1),
        args.flags,
      ),
  },
  check: {
    usage:
      "mahler check --workspace <path> [--repo <name>] [--issue <ISSUE> | --path <worktree>] [--fresh] [--strict] [--guarded]",
    summary: "Run the configured checks. A check that already passed on the same clean tree is not rerun; --fresh reruns everything. --strict also fails when an issue's frozen tester suite, or a guarded suite whose paths the change touches, has no recorded pass on the current tree. --guarded runs those guarded suites.",
    positionals: 0,
    flags: { ...workspace, repo: "string", issue: "string", path: "string", fresh: "boolean", strict: "boolean", guarded: "boolean" },
    run: (args) => check(args.flags),
  },
  acceptance: {
    usage:
      "mahler acceptance freeze|manifest|run|carry --workspace <path> (--issue <ISSUE> | --project <slug>) [--repo <name> --commit <sha|base..sha> [--worktree <dir>] [--reason <why>] [--drop <file>[,<file>...]] [--run <command>]] [--tester [--branch <ref>] [--fresh]] [--out <file>]; carry: --issue <ISSUE> --reason <why> [--repo <name>]",
    summary:
      "Freeze a tester's acceptance tests, write the revision manifest, or run the project acceptance suite (with --tester: an issue's frozen tester suite, recording the result; --fresh first resets each tester worktree to its frozen commit, so earlier runs' merges don't carry in).",
    positionals: 1,
    flags: {
      ...workspace,
      issue: "string",
      project: "string",
      repo: "string",
      commit: "string",
      worktree: "string",
      reason: "string",
      drop: "string",
      run: "string",
      tester: "boolean",
      fresh: "boolean",
      branch: "string",
      out: "string",
    },
    run: (args) =>
      acceptance(
        required(args.rest[0], "action is required: freeze, manifest, run, or carry"),
        args.flags,
      ),
  },
  capacity: {
    usage: "mahler capacity --workspace <path>",
    summary: "Show agent and heavy-command capacity.",
    positionals: 0,
    flags: workspace,
    run: (args) => capacity(workspaceFlag(args.flags)),
  },
  mark: {
    usage:
      'mahler mark <ISSUE> tester-start|tester-done|review-start|review-done|promoted --workspace <path> [--note "<text>"]',
    summary:
      "Record a boundary no command sees (a tester or reviewer starting or reporting back, promotion) in the issue's event log, for mahler timings.",
    positionals: 2,
    flags: { ...workspace, note: "string" },
    run: (args) =>
      mark(
        required(args.rest[0], "issue identifier is required"),
        required(args.rest[1], "mark name is required"),
        args.flags,
      ),
  },
  timings: {
    usage: "mahler timings --workspace <path> [--issue <ISSUE>] [--since <YYYY-MM-DD>] [--no-prs] [--json]",
    summary:
      "Report where issues' time went, from the events Mahler's commands record and the PRs opened from their branches. --no-prs skips the forge; --json prints the data.",
    positionals: 0,
    flags: { ...workspace, issue: "string", since: "string", "no-prs": "boolean", json: "boolean" },
    run: (args) => timings(args.flags),
  },
  cleanup: {
    usage: "mahler cleanup <ISSUE> --workspace <path> [--dry-run] [--remote]",
    summary:
      "Remove an issue's clean worktrees, tester worktrees included. Issue branches are kept; tester branches are deleted locally, and on their remote with --remote, only when named for the issue: a long-lived branch such as main, or a branch a tester branch was cut from, is never deleted. --dry-run lists what would be removed.",
    positionals: 1,
    flags: { ...workspace, "dry-run": "boolean", remote: "boolean" },
    run: (args) =>
      cleanup(required(args.rest[0], "issue identifier is required"), args.flags),
  },
  doctor: {
    usage: "mahler doctor <workspace>",
    summary: "Verify a workspace's install.",
    positionals: 1,
    flags: {},
    run: (args) => doctor(required(args.rest[0], "workspace path is required")),
  },
  "linear-template": {
    usage: "mahler linear-template issue|project|task",
    summary: "Print the JSON template for a Linear issue or project, or a local task.",
    positionals: 1,
    flags: {},
    run: (args) =>
      printLinearTemplate(
        required(args.rest[0], "template kind is required: issue, project, or task"),
      ),
  },
};

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

function main(argv: string[]): void {
  const [name, ...tail] = argv;
  if (name === undefined || name === "help" || name === "--help" || name === "-h") {
    const topic = name === "help" ? tail[0] : undefined;
    if (topic && commands[topic]) commandUsage(commands[topic]);
    else usage(console.log);
    return;
  }
  const command = commands[name === "--version" ? "version" : name];
  if (!command) {
    usage(console.error);
    throw new Error(`unknown command: ${name}`);
  }
  // Checked before parsing so help never runs a command, whatever else is passed.
  if (wantsHelp(tail)) {
    commandUsage(command);
    return;
  }
  try {
    command.run(parseArgs(tail, command));
  } catch (error) {
    if (error instanceof UsageError) {
      throw new UsageError(`${error.message}\nUsage: ${command.usage}`);
    }
    throw error;
  }
}

function commandUsage(command: Command): void {
  console.log(`Usage: ${command.usage}\n\n${command.summary}`);
}

function usage(print: (text: string) => void): void {
  const lines = Object.values(commands).map((command) => `  ${command.usage}`);
  print(`Usage:\n${lines.join("\n")}\n  mahler <command> --help`);
}
