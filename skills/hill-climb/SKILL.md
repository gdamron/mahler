---
name: hill-climb
description: Work continuously toward a goal measured by a frozen eval or acceptance suite — interview the human, agree on how progress is scored and what constraints bound the climb, have a tester write and freeze the measure, then run one conductor step at a time, keeping only steps that improve the score, and land the gains in checkpoint PRs.
---

# Hill Climb

A climb pushes one measured goal as far as the budget allows: faster, smaller,
more accurate, more cases handled. The composer owns the loop and the
scoreboard. Each step is a fresh conductor that makes one change; the composer
scores it against a frozen measure and keeps it only if the score improved.
Kept steps collect on one climb branch and reach the base branch in
checkpoint PRs.

Most climbs start from a short prompt ("make the cache client's cold start
faster", "get the parser through as many of these fixtures as you can"),
with no Linear issue. The climb becomes a local task, so it gets the same
issue root, tester worktree, freeze, and recorded suite runs as any other
work. A climb may also start from a Linear issue; it works the same way.

The setup is most of the value. A climb against a vague goal or a measure
that can be gamed produces confident, wasted work, so don't start stepping
until steps 1 to 6 below are done and the human has agreed to them.

## Triggers

- "hill climb on X", "climb toward X", "keep improving X until ..."
- "make X as fast / small / accurate as you can"
- a goal with a number to push, or a set of cases to work through, that has
  no fixed end state the human can name up front

A goal with a fixed, known end state is an ordinary task: write it with the
write-issue skill and conduct it. Climb only when progress is a gradient.

## Required Policies

- judgment
- interview
- issue-selection
- sub-agent-delegation
- risk
- verification
- merge
- workspace-safety
- handoff

## Allowed Commands

- `mahler task <slug> --agent <agent> --task-file <task.json>` and
  `mahler linear-template task`
- `mahler acceptance freeze --workspace <workspace> --issue <ISSUE> --repo <repo> --commit <sha> [--run "<command>"] [--worktree tests/<dir>] [--reason "<why>"]`
- `mahler acceptance run --workspace <workspace> --issue <ISSUE> --tester [--repo <repo>] [--branch <ref>]`
- `mahler check --workspace <workspace> --issue <ISSUE> [--strict]`
- `mahler capacity --workspace <workspace>`
- `mahler decide --rule <rule> --description "<one line>" --reason "<why>" --issue <ISSUE> --agent <agent>`
- `git -C <worktree> reset --hard <sha>`, only in the climb's own worktree and
  tester worktrees, only as the Score step describes, and only while no
  sub-agent is working in them
- `git -C <worktree> branch <name> <sha>` to cut a checkpoint branch
- read-only git, status, and diff commands
- runtime-native agent launch for testers, climb-step conductors,
  checkpoint conductors, and read-only explore agents
- the merge skill's commands, only when the climb's constraints allow the
  composer to merge

## Expected Inputs

- The human's goal, usually a sentence or two in conversation
- `.harness/decisions/INDEX.md` and the knowledge store's `INDEX.md`
- `CLIMB.md` under `.harness/issues/<ISSUE>/`, when resuming a climb

## Process

### Set Up

1. **Interview.** Follow the interview policy, one question at a time, with
   your recommended answer for each. Explore the code first so you ask only
   what it can't tell you. Reach a shared answer to:
   - **The goal**, in one sentence, and why it matters now.
   - **The measure:** what number or set of cases shows progress, and which
     direction is better. "Faster" isn't a measure; "p50 cold start of the
     cache client on the bundled fixture, lower is better" is.
   - **The guards:** what must not get worse while the number moves (existing
     behavior, public interfaces, memory, readability, a dependency budget).
   - **Done:** a target score, if there is one. Many climbs have none and end
     on the budget.
   - **Overfitting:** how a step could raise the score without serving the
     goal (special-casing the eval's inputs, caching across runs, trading an
     unmeasured property), and how the measure will resist it.
   - **Scope fences:** which repos and paths steps may change, and what is
     off limits: protected areas, new dependencies, public API changes.

   Restate the agreed goal back to the human in a few lines before going on.
2. **Choose the measure's form.** Recommend one and say why:
   - **Acceptance tests** when progress is a set of behaviors, each present or
     not: fixtures to pass, edge cases to handle, error paths to cover. The
     score is the number of target tests passing. Prefer this form: it is
     deterministic, and a kept step can't regress silently.
   - **An eval** when progress is a quantity: latency, size, throughput,
     accuracy over a dataset, a cost. The score is a number with a direction,
     printed by a script the tester writes. Use a judge model only when no
     measurable proxy exists; then fix the judge's model and rubric in the
     frozen files, score each candidate several times, and treat the judge's
     spread as noise.

   Either form has guard tests beside the score. For a dataset eval, also
   agree on a held-out split the steps never see (see step 4).
3. **Agree on the constraints.** Ask about each, recommend a default, and
   record the answers in `CLIMB.md`:
   - **Budget:** a wall-clock limit, a step limit, or both. Default: 20 steps
     or 4 hours, whichever comes first.
   - **Plateau:** how many rejected steps in a row end the climb. Default: 5,
     after one tier escalation (see step 9).
   - **Step tier:** the conductor tier for steps (delegate skill). Default
     `light`, escalating to `standard` on a plateau.
   - **Checkpoints:** when kept gains become a PR: every N kept steps, at
     score thresholds, or only at the end. Default: every 5 kept steps and at
     the end.
   - **Landing:** one of
     - *branch only:* no pushes or PRs; the human lands the climb branch;
     - *PRs, the human merges* (the default);
     - *PRs, the composer merges* what the merge policy allows. This is the
       human's Tier 2 go-ahead for those merges, given up front. It never
       covers a PR the merge policy sends to the human (labels, paths), and
       never a Tier 3 guardrail.
   - **Check-ins:** when to report to the human: each checkpoint (default),
     every N steps, or only at the end; and whether the human will be away.
     While the human is away, anything that needs a go-ahead the constraints
     don't already give waits under "Waiting on the human" in `CLIMB.md`, and
     the climb goes on where it can.
   - **Risk level** of the climb task, with its reason (risk policy). It sets
     the review depth at checkpoints.
4. **Write the task.** Write a local task with the write-issue skill and
   `mahler task climb-<slug> --task-file <task.json>` (identifier
   `local-climb-<slug>`), or use the Linear issue the climb came from. The
   description states the goal, the measure and its direction, and the
   target. The acceptance criteria are the target and the guards; the
   protected areas are the scope fences plus the measure's files. Then
   create `CLIMB.md` from the template below.
5. **Have a tester write the measure.** Launch a tester in climb mode (see
   the acceptance-test skill) before any step runs, on a different model from
   the step conductors where the install allows it. Its brief gives the
   agreed goal, the measure's form, the guards, the overfitting risks, and
   the worktree `<issue root>/tests/<repo>`. Its suite's command must:
   - exit non-zero only when a guard fails, or when the measure itself
     couldn't run;
   - print the score as its last `acceptance-summary:` line, for example
     `acceptance-summary: score=412ms p50 (lower is better); guards 14/14` or
     `acceptance-summary: 31 of 48 targets pass; guards 9/9`.

   For a held-out split, the tester writes it in a second worktree
   (`tests/<repo>-holdout`) with its own command.
6. **Approve, freeze, and take a baseline.** Show the human the tester's
   criteria-to-tests table and what the score measures, and get their
   go-ahead: the measure is their definition of better. Freeze each tester
   worktree with `mahler acceptance freeze --issue <ISSUE> --repo <repo>
   --commit <sha> --run "<command>"` (add `--worktree tests/<repo>-holdout`
   for the held-out split), and record the commit each freeze prints in
   `CLIMB.md`. Scoring runs against whatever `repos/<repo>` has checked out,
   so pass no `--branch`. Run
   the measure against the base branch three times, or as often as its cost
   allows, and record the baseline and its spread. Set the **margin**: the
   smallest gain that counts as real, at least the baseline's spread. A
   deterministic test count needs no margin beyond one test.

### Climb

7. **Step.** Launch one conductor in climb-step mode (see the conduct skill)
   on the step tier. The first step's brief also says to create the climb
   worktree `repos/<repo>` on the climb branch (named by the branching
   policy, for example `<user>/<ISSUE>-climb`) from the base branch.
   Each brief gives:
   - the goal, the measure's direction, and the scope fences;
   - the current best score, the last few scores, and what each kept or
     rejected step tried, so no idea is tried twice;
   - what the last run showed: which target tests fail, or the eval's
     breakdown, from its log in `.harness/issues/<ISSUE>/`. Never the
     measure's source, and never held-out results;
   - one idea to try, from the `Ideas` list in `CLIMB.md`, or room to choose
     one when the list is empty.

   Steps run one at a time: each starts from the best commit so far.
8. **Score.** When the step reports its commit:
   1. Reset each tester worktree to its frozen commit (`git -C
      <tests worktree> reset --hard <frozen sha>`), so the run merges this
      candidate alone and none of the rejected ones before it. The tester
      worktrees are scratch, and the reset leaves the frozen files as frozen.
   2. Run `mahler acceptance run --issue <ISSUE> --tester`. Read the score
      from the `acceptance-summary:` line it prints. Never type a score from
      memory or from the step's report.
   3. **Keep** the step when the guards held (the run passed) and the score
      beat the best by at least the margin. For acceptance tests, also check
      in the run's log that no target test that passed before now fails. A
      kept step's commit becomes the best.
   4. **Reject** it otherwise: reset the climb worktree to the best commit
      (`git -C repos/<repo> reset --hard <best sha>`). The rejected commit
      stays in the log, with its sha and why it lost.
   5. Write the row in `CLIMB.md` before launching the next step, so a new
      session can resume from it.

   A score that moves inside the margin is noise: reject it. When a judge
   model or a timing measure is noisy, score a candidate that looks like a
   win again before keeping it.
9. **Adjust.** After each step, check the stop conditions and the budget,
   and don't start a step the remaining time can't finish (use the median
   step time in the log). When steps keep losing:
   - after half the plateau limit, escalate the step tier one level, or
     launch a read-only explore agent to propose new ideas from the code and
     the log;
   - at the plateau limit, stop and report.

   If the held-out score falls while the main score rises, the climb is
   overfitting: stop and report.
10. **Checkpoint.** When the constraints call for one, pause stepping and
    land the gains:
    1. Launch a conductor in issue mode on the climb task, objective "land
       checkpoint N of the climb: the climb branch at `<sha>`, score `<old>`
       to `<new>`". It runs the conduct skill's review and PR steps, with
       the reviewer's tier from the risk level and its brief asking it to
       look for changes that serve the measure rather than the goal. Review
       fixes land on the climb branch, and the composer scores them again:
       they may not cost the gains or break a guard.
    2. Cut `<climb branch>-cp<n>` at the scored commit and open the PR from
       it, so the climb branch can move on. A PR claims the measured
       improvement, not the climb's target; its verification record gives the
       recorded run (score and guards) and the held-out score.
    3. Under *branch only*, skip the PR: record the checkpoint's sha and
       score for the human instead.
    4. The next checkpoint stacks on this one while it is open (its PR
       targets `<climb branch>-cp<n>`). After one merges, rebase the climb
       branch onto the base branch and score it again before the next step.
    5. Merge with the merge skill only under *PRs, the composer merges*, and
       only what the merge policy allows; hand the rest to the human with
       the verification record.
    6. Report to the human when the check-ins say so: score history, kept
       and rejected steps, PR links, and what the climb will try next.
11. **Finish.** At a stop condition: land a final checkpoint when the climb
    branch holds kept steps no checkpoint covers, then report the baseline,
    the best score, the held-out score, the PRs, the ideas left untried, and
    why the climb stopped. The tester's suite is discarded as usual; the
    measure itself may be worth keeping as a benchmark, so ask the human
    (see "Promoting Acceptance Tests" in the verification policy).

### Disputes About the Measure

When a step, a reviewer, or you find that the measure rewards something the
goal doesn't want, or misses a guard the goal needs, pause the climb. The
measure is the human's definition of better, so the human decides. When the
measure changes, the tester changes it, you freeze again with `--reason`,
and you take a new baseline: scores before and after aren't comparable, so
the log starts a new section.

### Resuming

`CLIMB.md` holds everything a later session needs: the agreed goal,
constraints, frozen commits, baseline, best commit, and every step. Resume
by reading it, checking that the climb worktree is at the best commit, and
continuing from the next step. Spent budget stays spent: a climb resumed
after its wall-clock limit needs the human's go-ahead for more.

## CLIMB.md Template

```md
# Climb: <goal in a few words>

- Composer: <agent>
- Task: <ISSUE> (<local task or Linear URL>)
- Risk: <level>: <reason>
- Climb branch: <climb branch> in repos/<repo>, from <base branch>

## Goal

<!-- The agreed goal, in one or two sentences. -->

## Measure

- Form: acceptance tests | eval
- Score: <what it measures>, <higher | lower> is better
- Target: <score>, or none
- Guards: <what must not get worse>
- Overfitting risks: <how a step could game it, and what resists it>
- Held-out split: <worktree, or none>
- Frozen: tests/<repo> at <sha>; tests/<repo>-holdout at <sha>
- Baseline: <score> (spread <n> over <k> runs)
- Margin: <smallest gain that counts>

## Constraints

- Budget: <steps> steps / <hours>, started <time>
- Plateau: <n> rejected steps in a row
- Step tier: <tier>, escalate to <tier>
- Checkpoints: <rule>
- Landing: branch only | PRs, the human merges | PRs, the composer merges
- Check-ins: <rule>; human away: <yes | no>
- Scope fences: <repos and paths steps may change; what is off limits>

## Best

- Commit: <sha>, score <score>, step <n>

## Steps

| # | Idea | Tier | Commit | Score | Guards | Kept | Time | Note |
|---|---|---|---|---|---|---|---|---|

## Checkpoints

| # | Commit | Score | Held-out | Branch | PR | Status |
|---|---|---|---|---|---|---|

## Ideas

- [ ] <untried idea>

## Waiting on the Human

-

## Decisions

| Decision | Approved by | Reason |
|---|---|---|
```

## Required Outputs

- A local task (or the Linear issue) for the climb, with the measure and the
  guards as its criteria
- A frozen measure, approved by the human, and a recorded baseline
- A current `CLIMB.md`, written after every step
- Checkpoint PRs, or checkpoint commits under *branch only*, each with its
  recorded score
- Reports to the human at each check-in, and a final report
- Workflow deviations recorded in `CLIMB.md` or the task's `HANDOFF.md`; a
  ledger note only when the reason generalizes

## Stop Conditions

- the target score is reached
- the budget is spent, or the next step can't finish inside it
- the plateau limit is reached after the tier escalation
- the held-out score falls while the main score rises
- the measure is in dispute: wait for the human
- a guard fails on the base branch after a checkpoint merges
- a step needs to change something outside the scope fences, or to add what
  the constraints rule out: ask the human
- the next step crosses a Tier 3 boundary, or needs a Tier 2 go-ahead the
  constraints don't give: record it under "Waiting on the Human" and stop
  that line of work
- the human asks to stop: finish the step in flight, score it, write
  `CLIMB.md`, and report
