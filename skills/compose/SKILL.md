---
name: compose
description: Plan a Linear project, a set of issues, or a goal agreed in conversation, dispatch one conductor per issue, verify the project against its acceptance criteria, and synthesize results for the human.
---

# Compose

The composer is the human's primary interface for multi-issue work. It plans,
dispatches conductors, answers their escalations, and reports synthesis. It
does not write code; each issue's work belongs to that issue's conductor. Handed
a single issue, the composer skips this skill and follows the conduct skill
itself: one issue never needs a composer layer.

## Triggers

- "work on project X in Linear" (when the active profile is `composer`)
- "work on MAH-1, MAH-2, and MAH-3"
- "run the backlog for project X"
- a goal the human describes in conversation, without Linear

A goal with no fixed end state, where progress is a score to push (faster,
smaller, more cases passing), is a climb: follow the hill-climb skill
instead.

## Required Policies

- judgment
- issue-selection
- interview
- sub-agent-delegation
- merge
- risk
- verification
- workspace-safety
- handoff

## Allowed Commands

- `mahler linear-template project` and `mahler linear-template task`
- `mahler task <slug> --agent <agent> --task-file <task.json>`
- `mahler acceptance freeze|manifest|run --workspace <workspace> --project <slug> ...`
- `mahler acceptance carry --workspace <workspace> --issue <ISSUE> --reason "<why>"`,
  to carry a tester suite's last pass across a change that can't affect it
  (see "Running the Tester's Suite" in the verification policy). Only you
  run it; record each carry in `COMPOSITION.md`
- `mahler decide --rule <rule> --description "<one line>" --reason "<why>" --issue <ISSUE> --agent <agent>`
- Linear MCP project and issue lookup, and creating the issues in a plan the
  human approved (see the write-issue skill)
- `mahler capacity --workspace <workspace>`
- runtime-native agent launch for conductors (sub-agents, agent teams, or
  headless sessions such as `claude -p` / `codex exec`)
- read-only git, status, and diff commands across issue workspaces

## Expected Inputs

- A Linear project name or ID, an explicit list of issue identifiers, or a
  human goal to decompose into issues
- The project's acceptance criteria from the human, when they wrote them
- `.harness/decisions/INDEX.md` and the knowledge store's `INDEX.md`

## Process

1. **Resolve scope.** For a project, use Linear MCP `get_project` and
   `list_issues`, then apply the eligibility rules in the issue-selection
   policy. For an explicit list, use `get_issue` for each; named issues are in
   scope as named, but stop and ask if one is blocked or already active. For
   a goal agreed in conversation, decompose it into local tasks with
   `mahler task` (see the issue-selection policy) and get the human's go-ahead
   on the list, its criteria, and its risk levels.
2. **Plan.** Write `.harness/projects/<slug>/COMPOSITION.md` from the template
   below (`<slug>` is the project slug, or a short name for an ad hoc list).
   Order issues by blockers, then priority, then oldest update/create
   timestamp, and group them into waves: an issue joins a wave only when its
   blockers are done or can be stacked on an open PR (its PR targets the
   blocker's branch, but the two issues are never linked into one GitHub
   stack). Issues likely to touch the
   same files go in different waves. An issue that holds several deliverables,
   each able to merge on its own, is often better split into several issues
   now than discovered as one long stack later.
3. **Specify.** Write every new issue with the write-issue skill: a risk
   label with its reason, acceptance criteria a tester can check without
   the code, and what those criteria assume. Get the human's go-ahead on new issues before creating them in
   Linear. When an issue is underspecified, or issues share
   an interface, add a section under `Specifications` in `COMPOSITION.md`
   (clarified acceptance criteria, contracts between issues, non-goals) and
   point the conductor brief at it. Use the interview skill with the human
   when the plan has open questions that change scope.
3a. **Set up project acceptance.** When the human wrote project criteria and
   `acceptance` is configured, make sure they are in
   `<acceptance.path>/projects/<slug>/CRITERIA.md` with IDs (P1, P2, ...), and
   launch a tester in project mode before the first wave (see the
   verification policy). When its PR merges in the acceptance repo, freeze
   the suite at the merged commit with `mahler acceptance freeze --project
   <slug>`. Fill the traceability table in `COMPOSITION.md`: each criterion,
   the issues that serve it, and the tests that check it. A criterion no
   issue serves is a gap in the plan.
4. **Dispatch.** Run a premise check on each issue in the wave first (see
   "Premise Check" below), and fix what it finds in the issue.
   Run `mahler capacity --workspace <workspace>` before each wave. For each issue in the
   current wave, up to `concurrency.maxIssueAgents` in `.harness/config.json`
   (and none while capacity reports `busy`; raising the cap is a recorded
   deviation), launch a conductor with a sub-agent brief built with the
   delegate skill: base profile `conductor`, issue mode, a tier chosen from the
   issue's risk and ambiguity, authority `edit`, objective
   "carry `<ISSUE>` through the conduct skill to open, reviewed PRs", the
   `maxSliceAgents` and `maxHeavyCommands` caps, a rough expected size,
   context link to its `Specifications` section and the project's labels
   (the conductor records them as `projectLabels`), results destination the
   issue's `HANDOFF.md` plus a reply to the composer. Exactly one conductor
   owns an issue at a time.
5. **Choose an execution mode** and record it in `COMPOSITION.md`. Prefer
   conductors that can launch their own sub-agents. If the runtime cannot
   nest agents that deep:
   - launch conductors as independent top-level sessions (e.g. headless
     `claude -p` or `codex exec` in the product workspace) and monitor them
     through their `HANDOFF.md`, or
   - act as the conductor for each issue yourself: follow the conduct
     skill per issue, launching slice conductors and reviewers directly and keeping
     each issue's state in its own `HANDOFF.md`.

   **Composer as conductor for forced hand-backs.** Nesting can work and
   still cost too much: a conductor is handed back control while its own
   tester or reviewer is still running, replies early, and the sub-agent's
   report then reaches you instead of it. Acting as the conductor yourself
   removes that layer, at the price of every sub-agent report landing in
   your context. Choose it only inside these limits:

   - **The trigger:** a conductor in this composition has been handed back
     control while its sub-agents were still running at least twice, or the
     same runtime did so in the previous composition and nothing about it
     has changed. Don't choose this mode on a guess.
   - **Size:** one issue, or a batch of at most three issues.
   - **One at a time:** you conduct one issue to open, reviewed PRs before
     starting the next. Waves of parallel issues need conductors.
   - **Each issue is small enough:** no slice conductors, a stack of at most
     five PRs, and no more than about six sub-agent reports expected (a
     tester, a reviewer, and their follow-ups).
   - **Never for a larger project:** with four or more issues, or any issue
     past those sizes, keep conductors and work from their report files
     (see "Reports" in the sub-agent delegation policy), even when
     hand-backs are frequent.
   - **When to switch back:** once you have taken twelve sub-agent reports
     in this composition, or an issue outgrows the sizes above, finish the
     issue in hand and give the rest to conductors.

   In this mode you still keep one `HANDOFF.md` per issue, read each
   sub-agent's short reply first and open its report file only for what you
   need, and never review your own implementation: the reviewer and tester
   stay separate sub-agents. Record the mode, the trigger you saw, and the
   issues it covers in `COMPOSITION.md`.
6. **Monitor.** Track each conductor through its replies and
   `.harness/issues/<ISSUE>/HANDOFF.md`. A reply that starts with `Interim:`
   is progress, not a result: the conductor still has sub-agents running, so
   don't merge or advance a wave on it. Answer escalations:
   - Tier 2 requests from conductors: the composer may approve or deny them
     (see the judgment policy); log each approval in `COMPOSITION.md`.
   - Scope changes that affect other issues or the project goal, conflicts
     between conductors, or a conductor blocked twice on the same
     problem: escalate to the human.
   - Disputes over frozen acceptance tests: decide them (see the verification
     policy) and record each decision in `COMPOSITION.md`. A dispute that
     changes what the human's project criteria mean goes to the human.
   - A report from a sub-agent you didn't launch (a conductor's tester or
     reviewer whose reply reached you): don't act on it. Send its path to
     the conductor that launched it (see "Reports" in the sub-agent
     delegation policy).
   - Review findings a conductor escalates, and check-ins about work that has
     outgrown its estimate: decide yourself what matters (see the review
     policy) rather than passing every finding
     back as more work. Batch the set-aside findings for the human to triage
     before any of them becomes a new issue, then write the approved ones with
     the write-issue skill.
7. **Merge and advance waves.** When a conductor reports PRs ready to
   merge, use the merge skill: labels and paths first, then the risk level's
   verification, then readiness. Merge what the merge policy allows
   (a stack in one step with `gh stack merge`, or predecessors first
   without it); hand everything else to the human
   with its verification record. Read the record's `Promoted` line first:
   acceptance tests are dropped by default, so don't accept "kept all" or a
   keep over the size budget without the reason behind each kept test (see
   "Promoting Acceptance Tests" in the verification policy), and record any
   over-budget approval you give in `COMPOSITION.md`. The kept tests are in
   test-only PRs that merge after the feature. After each wave merges, run the project
   suite on the base branches (`mahler acceptance run --project <slug>`) and
   update the traceability table; a failing criterion becomes new work. Start
   dependent issues once their blockers merge, or stack them on an open PR when
   waiting would stall the plan. Revise the plan when results change its
   assumptions.
8. **Synthesize.** Report to the human: per-issue status and PR links, which
   project criteria pass, risks, decisions needed, and what the next wave
   will do. The project is done when every criterion passes on the base
   branches, not when the last issue merges. Keep `COMPOSITION.md`
   current so a later session can resume from it.

When the human asks for something new mid-project ("fix that now"), a rough
size and a suggested cut before starting usually beat a quick yes. For example:
"the reported bug is one small PR; closing every related path is four or
five. I suggest the first."

When the human asks you to pause, reply in the same turn with what is in
flight and where each piece will stop. Ask conductors to finish and push their
current commit, update `HANDOFF.md` and report, without starting new review
rounds. Then save state in `COMPOSITION.md`. A pause means wrapping work up
cleanly, not leaving it half-merged: keep base branches releasable.

## Premise Check

An issue is written before the code it changes has settled: blockers merge,
other issues move the same files, and the writer guessed where the code
could not be read yet. A guess the conductor finds mid-flight costs a stop,
a decision from you, and often a tester's suite frozen again. Found before
dispatch it costs minutes.

So before dispatching an issue, check it against the base branch as it is
now. The check is read-only and takes about fifteen minutes. Do it
yourself, or give it to a read-only sub-agent at the light or standard tier
(the delegate skill). It answers four questions:

1. **Each assumption** in the issue's Assumes section: true, false, or
   unknown, with the file that shows it.
2. **Each criterion:** can it be read two ways? Name both readings.
3. **Reach:** does the work need a change outside the repos the issue
   names, in an area the issue protects, or one the risk policy lists as a
   signal? If so, read the risk level again before dispatch.
4. **Files:** which files will it edit, and which issues in flight edit the
   same ones?

What follows:

- **All hold:** dispatch.
- **A false assumption or a two-way criterion:** fix the issue first, and
  note in it what it is now written against. You decide when the fix stays
  inside the issue's outcome. The human decides when it changes scope or
  product behavior. A failed premise that changes the deliverable means
  splitting the issue.
- **An unknown that reading can't settle:** a spike, whose deliverable is a
  written finding (see the write-issue skill).
- **Files shared with an issue in flight:** move one of the two to a later
  wave, or name the shared files in both briefs.

Record the result under the issue's `Specifications` section in
`COMPOSITION.md`: the commit it was checked against, what it found, and
what changed in the issue.

The check earns the most on an issue written before its blockers merged,
and on a later PR of an issue whose earlier PR changed the ground. Skip it
only for an issue you wrote in this session against the current base
branch, and record that you skipped it.

It is a reading, so it has limits. It doesn't catch a bug in a tester's
suite, and its own figures (a size estimate, a byte count) can be wrong:
treat them as estimates.

## COMPOSITION.md Template

```md
# Composition: <project or goal>

- Composer: <agent>
- Source: <Linear project URL or issue list>
- Project labels: <labels, or none>
- Execution mode: nested sub-agents | separate sessions | composer-as-conductor
- Concurrency: <maxIssueAgents> issue agents (from `.harness/config.json`; note any override and why)

## Goal

<!-- The outcome the human asked for, in one or two sentences. -->

## Plan

| Wave | Issue | Title | Risk | Depends on | Repos | Conductor (tier) | Status | PRs | Merge |
|---|---|---|---|---|---|---|---|---|---|

## Acceptance Criteria

- Suite: <acceptance repo>/<path>/projects/<slug>/ (frozen at <sha>), or none

| Criterion | Issues | Tests | Status |
|---|---|---|---|

## Specifications

### <ISSUE>

- Premise check: <commit checked against; what it found; what changed>
- Clarified acceptance criteria:
- Interfaces with other issues:
- Non-goals:

## Approvals and Decisions

| Decision | Approved by | Reason |
|---|---|---|

## Risks

-

## Next Steps

-
```

## Required Outputs

- A current `COMPOSITION.md` under `.harness/projects/<slug>/`
- A premise check recorded for each dispatched issue, or the reason it was
  skipped
- One conductor brief, with tier and reason, per dispatched issue
- A synthesis report to the human
- Workflow deviations recorded in the affected issue's `HANDOFF.md`, or in
  `COMPOSITION.md` when they span issues; a ledger note only when the reason
  generalizes

## Stop Conditions

- a named Linear project or issue can't be fetched, or its metadata is
  incomplete
- no eligible issues remain
- the next step crosses a Tier 3 boundary (bypassing required CI or branch
  protection): pause for the human
- a PR needs human review under the merge policy: hand it off and continue
  with other work
- the plan requires scope beyond the requested project or issue set
- conductors conflict over the same code and cannot be serialized without a
  human decision
