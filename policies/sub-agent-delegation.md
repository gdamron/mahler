# Sub-Agent Delegation Policy

Composer and conductor agents delegate scoped work to sub-agents through the
native/runtime agent capabilities available in the current environment. Mahler
does not launch sub-agents itself and does not provide `mahler subagent ...`
commands.

Delegation is an aid to investigation, implementation, and review. The
delegating agent remains responsible for coordination, integration, quality
checks, and synthesis. The human developer remains the final accountable
authority.

## Delegation Hierarchy

```text
human
  └── composer          plans multiple issues; one conductor per issue; merges
        └── conductor   owns one issue; works directly by default
              ├── conductor (slice mode)  edits, commits, and pushes one slice
              ├── tester                  writes acceptance tests from the spec
              └── reviewer                read-only review of a finished diff
```

A composer also launches a tester in project mode for a project's acceptance
suite (see the verification policy). In a hill climb, the composer launches
a tester in climb mode for the measure and one conductor in climb-step mode
per step (see the hill-climb skill).

- A human may task any level directly. A composer handed a single issue
  conducts it itself rather than adding a layer.
- Delegation is a tool, not a default: use the delegate skill to decide
  whether a sub-agent earns its context cost, and which tier to launch it on.
- Each agent reports to its parent. Escalations travel up one level at a time.
- The issue's conductor owns its `HANDOFF.md`; the composer owns
  `COMPOSITION.md`. Sub-agents report status and results to their parent
  rather than rewriting those records, but any agent may record its own
  workflow deviations (see the judgment policy).
- If the runtime cannot nest agents as deep as the hierarchy needs, the parent
  either launches the child as an independent top-level session or performs
  the child's role itself, following the child's skill. Record the chosen mode
  where the parent keeps its plan.

## Role Selection

- Prefer configured or predefined sub-agent roles by default; the delegate
  skill maps common needs to roles.
- Choose the closest fitting configured role, then specialize it in the brief
  when the task needs narrower instructions.
- Use an ad hoc role only when no configured role fits. The brief must state why
  the ad hoc role is needed, what it is allowed to do, and where its scope ends.
- Do not invent broader authority than the current issue, active profile,
  workspace guardrails, or human instruction allows.

## Authority

Sub-agents are read-only by default.

Use `authority mode: read-only` unless the delegating agent explicitly grants
edit authority in the brief. A read-only sub-agent may inspect files, search code,
run non-mutating commands, and report findings, but must not modify files,
create commits, push branches, open PRs, or change issue-tracker state.

If edit authority is granted, the brief must state the exact allowed
modification scope: repos, files, paths, command classes, and any protected
areas. Standard grants by role:

- **Conductor, slice mode (from a conductor):** edit within its slice
  worktree, commit, and push its slice branch. It does not open PRs, merge,
  force-push shared branches, change issue-tracker state, or delegate further.
- **Reviewer:** read-only. It may run tests and checks to validate findings.
- **Tester:** edit test files only, in its own worktree outside `repos/`, on
  its own local branch. It does not read the implementation, merge, freeze,
  open PRs, or delegate (see the acceptance-test skill).
- **Conductor, issue mode (from a composer):** run the conduct skill for its
  one issue, including launching slice conductors and reviewers and opening
  PRs.

Only the composer merges, under the merge policy; sub-agents never merge or
bypass human review. For Tier 2 actions (see the
judgment policy) it asks its parent. A composer may give Tier 2 go-ahead to its
conductors; a conductor passes Tier 2 requests up to its own parent
rather than approving them. Tier 3 boundaries always go to the human.

## Model Tiers

Each install defines named tiers (Mahler's defaults plus the `models`
overrides in `.harness/config.json`, listed in `.harness/MODELS.md`): a
model and reasoning effort per runtime, or a hand-off to another skill, agent
type, or shell command (for example a cross-model review). Each profile has a default tier, baked into
its generated agent definition, and a list of tiers a parent may pick per
launch. Neither runtime reliably applies a launch-time effort (Claude's agent
tool can't set one; Codex applies an agent's own settings over spawn values),
so install generates a `<profile>-<tier>` agent for each other allowed tier. The parent picks with the delegate skill and records the
tier and reason in the brief. A tier outside the profile's allowed list is a Tier 1
deviation.

## Concurrency

Parallel agents share one machine. Caps live in `.harness/config.json` under
`concurrency`; `mahler capacity` reports them with the current load. The
top-level agent is responsible for the whole tree: it checks capacity before
each wave, holds new launches and heavy commands while the machine is busy, and
passes the relevant caps down in each brief. These are Tier 1 norms; raising a
cap is a recorded deviation.

## Required Brief Fields

Every delegated task should start from a written brief with these fields:

- Role: the sub-agent's role in this delegation.
- Base configured role/profile: the predefined role/profile used, or `none`.
- Agent and tier: the tier from `.harness/MODELS.md` (or the skill/agent it routes
  to) and a one-line reason.
- Specialization or ad hoc role description: narrower instructions, or the ad
  hoc role rationale when no configured role fits.
- Objective: the concrete outcome requested.
- Relevant context and links: issue IDs, Linear URLs, repo notes, prior findings,
  and files that should be read first.
- Allowed repos/files/paths: exact scope the sub-agent may inspect or modify.
- Constraints and guardrails: non-goals, protected areas, command limits, and
  policy reminders.
- Expected size (optional, for edit work): a rough estimate (PRs, changed
  lines, review rounds) and when to check back in, for example "if it needs
  more PRs than this, or a new kind of gap turns up".
- Authority mode: `read-only` or `edit`; default is `read-only`.
- Expected output format: findings, patch summary, test results, risks, open
  questions, or another explicit format.
- Results destination: the report file the sub-agent writes (see "Reports"),
  and where its short reply goes: the delegating agent, `HANDOFF.md`, or
  `COMPOSITION.md`.

## Sub-Agent Brief Template

```md
# Sub-Agent Brief

- Role:
- Base configured role/profile:
- Agent and tier:
- Specialization or ad hoc role description:
- Objective:
- Relevant context and links:
- Allowed repos/files/paths:
- Constraints and guardrails:
- Expected size:
- Authority mode: read-only
- Expected output format:
- Results destination: <issue root>/reports/<role>-<n>.md

## Instructions

- Stay within the allowed repos/files/paths.
- Treat authority as read-only unless this brief explicitly says `edit`.
- If authority mode is `edit`, modify only the allowed scope, take only the
  outward actions (commit, push, PR) the brief names, and leave a concise change
  summary for the delegating agent.
- Stop and report back if required context is missing, scope is unclear, or the
  task appears to require broader authority.
- If the work grows well past its expected size, check in with a proposed
  cut rather than pushing on.
- If a tool, model, or service you need is unavailable (missing, out of
  usage, rate-limited, or not returning), use its fallback (see the delegate
  skill) or report back. Don't wait on it.
- If an action is refused (a declined permission prompt, a denied command, a
  blocked tool call), stop and report it. Don't do it another way, and don't
  take an action you know another agent was refused.
- Leave nothing running. Stop the servers, browsers, and other processes you
  started, and list them in your report. Stop only what you started; report
  any other process you find and leave it alone.
- Write your full final report to the results destination before you reply,
  then reply with a summary of a few lines and that path. Writing that one
  file is allowed under read-only authority.
```

## Refusals and Cleanup

A refused action stays refused across the whole tree (see "When an Action Is
Refused" in the judgment policy). A parent whose own action was refused, or
that hears of a refusal from a sub-agent, passes it up and never briefs
another agent to take that action. When a later brief touches the same
ground, it says what was refused.

A brief that wants cleanup says so in its objective: which processes or files,
who started them, and who approved stopping or removing them. Without that, a
sub-agent stops only what it started itself (see "Processes" in the
workspace-safety policy) and reports the rest.

## Reports

A sub-agent's final report goes in a file, and its reply is a short summary
with the file's path. A reply can arrive late, be cut short, or reach an
agent that didn't ask for it; the file is always where the parent looks.

- **Where:** `<issue root>/reports/<role>-<n>.md`, beside the issue's
  `repos/` and `tests/` dirs, for example `reports/reviewer-2.md` for a
  second review. The parent picks the name and puts the full path in the
  brief's results destination. Outside an issue, the brief names another
  folder.
- **What:** everything the role's skill lists under its required outputs. A
  later report from the same sub-agent (a re-review, a dispute fix) is a new
  file, not an edit to the old one.
- **The reply:** the outcome in a few lines, anything that needs the parent
  now (a blocker, a refusal, a question), and the path.
- **Which one counts:** the file is the report of record. If a reply and its
  file disagree, go by the file and say so in `HANDOFF.md`.
- **No file:** a sub-agent that could not write its report says so in its
  reply and gives the full report there. The parent saves it to the path.
- **A report that isn't yours:** if a reply reaches you from a sub-agent you
  didn't launch, don't act on it. Pass its path to the agent that launched
  it, or to your parent.
- **Lifetime:** reports are working files. The parent carries what matters
  into `HANDOFF.md` (see below), and `mahler cleanup <ISSUE>` removes the
  folder with the issue's worktrees.

## Synthesizing Results

The delegating agent synthesizes sub-agent output into the active work record:

- Put durable issue status, changed files, checks run, blockers, risks, and next
  steps in `HANDOFF.md`.
- Put cross-issue plan, status, and approvals in `COMPOSITION.md`.
- Keep transient investigation notes in working notes when they do not need to
  survive handoff.
- Record workflow deviations in `HANDOFF.md`; if the reason generalizes beyond
  the issue, also add a `.harness/decisions/` ledger note.
- Do not paste raw sub-agent transcripts unless the detail is necessary for
  review; summarize the decision-relevant findings.
