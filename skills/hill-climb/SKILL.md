---
name: hill-climb
description: Work continuously toward a goal measured by a frozen eval or acceptance suite — interview the human, agree on how progress is scored and what constraints bound the climb, have a tester write and freeze the measure, then run one conductor step at a time, keeping only steps that improve the score, and land the gains in checkpoint PRs.
---

# Hill Climb

A climb pushes one measured goal as far as the budget allows: faster,
smaller, more accurate, more cases handled. You, the composer, own the loop
and the scoreboard. Each step is a fresh conductor that makes one change; you
score it against a frozen measure and keep it only if the score improved.
Kept steps collect on one climb branch and reach the base branch in
checkpoint PRs. Use it when progress is a gradient ("hill climb on X",
"make X as fast as you can"); a goal with a fixed end state is an ordinary
task (write-issue skill, then conduct).

## Rules

- **No steps before setup.** A vague goal or a gameable measure produces
  confident, wasted work. Don't launch a step until the human has agreed to
  the goal, the measure, and the constraints, and the measure is frozen.
- **The measure is the human's definition of better.** A tester writes it
  without seeing any climb code; only a dispute the human decides changes it.
- **Scores come from recorded runs.** Read each score from the
  `acceptance-summary:` line of `mahler acceptance run`, never from memory or
  a step's report.
- **One step at a time,** each from the best commit so far. Keep a step only
  when the guards held and the score beat the best by the margin; otherwise
  reset the climb worktree to the best commit.
- **Write `CLIMB.md` after every step,** before the next starts, so any
  session can resume from it.
- **Stay inside the constraints** the human set: budget, scope fences, and
  who merges. Anything else needs their go-ahead.

## Set Up

1. **Interview** (interview policy: one question at a time, each with your
   recommendation; explore the code first). Agree on:
   - **Goal:** one sentence, and why it matters now.
   - **Measure:** what shows progress and which direction is better.
     "Faster" isn't a measure; "p50 cold start of the cache client on the
     bundled fixture, lower is better" is.
   - **Guards:** what must not get worse (behavior, public interfaces,
     memory, dependencies).
   - **Target**, if any. Many climbs end on the budget instead.
   - **Gaming:** how a step could raise the score without serving the goal
     (special-casing the inputs, caching across runs), and how the measure
     resists it.
   - **Scope fences:** which repos and paths steps may change.

   Restate the agreed goal in a few lines before going on.
2. **Choose the measure's form,** and say why:
   - **Acceptance tests** when progress is behaviors, each present or not
     (fixtures, edge cases). The score is target tests passing. Prefer it: it
     is deterministic and can't regress silently.
   - **An eval** when progress is a quantity (latency, size, accuracy over a
     dataset). A judge model only when nothing measurable exists, with its
     model and rubric pinned and each candidate scored several times.

   Either form has guard tests. For a dataset eval, add a held-out split the
   steps never see.
3. **Agree on the constraints,** recommending these defaults:
   - **Budget:** 20 steps or 4 hours, whichever comes first.
   - **Plateau:** 5 rejected steps in a row end the climb.
   - **Step tier:** `light`, escalating to `standard` on a plateau.
   - **Checkpoints:** every 5 kept steps, and at the end.
   - **Landing:** *branch only* (no pushes or PRs), *PRs the human merges*
     (default), or *PRs the composer merges* within the merge policy. The
     last is the human's Tier 2 go-ahead given up front; it never covers a PR
     the merge policy sends to the human, or a Tier 3 guardrail.
   - **Check-ins:** at each checkpoint, and whether the human will be away.
     While they are, what needs a go-ahead the constraints don't give waits
     in `CLIMB.md` under "Waiting on the Human", and the climb goes on.
   - **Risk level,** with its reason; it sets review depth at checkpoints.
4. **Write the task:** `mahler task climb-<slug> --task-file <task.json>`
   with the write-issue skill (identifier `local-climb-<slug>`), or the
   Linear issue the climb came from. Criteria: the target and the guards.
   Protected areas: outside the scope fences, and the measure's files.
   Create `CLIMB.md` from the template at the end of this skill.
5. **Have a tester write the measure,** in climb mode (acceptance-test
   skill), in `<issue root>/tests/<repo>`, on a different model from the
   steps where the install allows. Its brief gives the goal, form, guards,
   and gaming risks. Its command exits non-zero only when a guard fails, and
   prints the score as its last `acceptance-summary:` line. A held-out split
   goes in `tests/<repo>-holdout` with its own command.
6. **Approve, freeze, baseline.** Show the human what the score measures and
   the tester's criteria-to-tests table, and get their go-ahead. Freeze each
   tester worktree (`mahler acceptance freeze --issue <ISSUE> --repo <repo>
   --commit <sha> --run "<command>"`, plus `--worktree tests/<repo>-holdout`
   for the split) and record each frozen commit in `CLIMB.md`. Run the
   measure on the base branch three times, or as often as it affordably can.
   Set the **margin**, the smallest gain that counts, at least the baseline's
   spread; for a test count, one test.

## Climb

7. **Step.** Launch one conductor in climb-step mode (conduct skill) on the
   step tier. The first brief says to create `repos/<repo>` on the climb
   branch (named by the branching policy, such as `<user>/<ISSUE>-climb`)
   from the base branch. Each brief gives the goal, the measure's direction,
   the scope fences, the best score and recent scores, what earlier steps
   tried, the last run's breakdown (failing targets, or the eval's parts,
   from its log in `.harness/issues/<ISSUE>/`), and one idea from `Ideas` in
   `CLIMB.md` or room to choose one. Never the measure's source or held-out
   results.
8. **Score** the step's commit:
   1. Reset each tester worktree to its frozen commit (`git -C <tests
      worktree> reset --hard <frozen sha>`) so the run merges this candidate
      alone, not the rejected ones before it.
   2. Run `mahler acceptance run --issue <ISSUE> --tester`, without
      `--branch`: it scores what `repos/<repo>` has checked out.
   3. **Keep** it when the run passed (guards held), the score beat the best
      by the margin, and, for tests, no target that passed before now fails
      (check the run's log). It becomes the best.
   4. **Reject** it otherwise: `git -C repos/<repo> reset --hard <best sha>`.
      A gain inside the margin is noise. Score a noisy win twice before
      keeping it.
   5. Log the step in `CLIMB.md`: idea, commit, score, kept or why it lost.
9. **Adjust.** Check the stop conditions. Don't start a step the remaining
   budget can't finish (use the median step time). After half the plateau
   limit, escalate the step tier or launch a read-only explore agent for new
   ideas. If the held-out score falls while the main score rises, the climb
   is overfitting: stop.
10. **Checkpoint,** when the constraints call for one. Pause stepping, and
    launch a conductor in issue mode to land the climb branch at `<sha>`
    (score `<old>` to `<new>`) through the conduct skill's review and PR
    steps. Its reviewer looks for changes that serve the measure rather
    than the goal. Review fixes land on the climb branch, and you score them
    again. Open the PR from `<climb branch>-cp<n>`, cut at the scored commit,
    so stepping can resume. The PR claims the measured gain, not the target;
    its verification record gives the recorded run and held-out score.
    - A later checkpoint stacks on an open one (targets its branch). After
      one merges, rebase the climb branch onto the base and score it again.
    - *Branch only:* record the checkpoint's sha and score instead of a PR.
    - Merge (merge skill) only under *PRs the composer merges*, and only what
      the merge policy allows. Report to the human at each check-in: score
      history, steps, PRs, what's next.
11. **Finish** at a stop condition: land a final checkpoint for kept steps
    no checkpoint covers, and report the baseline, best and held-out scores,
    PRs, untried ideas, and why the climb stopped. Ask the human whether the
    measure is worth keeping as a benchmark (see "Promoting Acceptance
    Tests" in the verification policy).

## Stop Conditions

- the target is reached, the budget is spent, or the plateau limit is hit
  after escalating
- the held-out score falls while the main score rises
- the measure is in dispute, or a guard fails on the base branch after a
  checkpoint merges
- a step needs something outside the scope fences or constraints, a Tier 2
  go-ahead they don't give, or crosses Tier 3: record it under "Waiting on
  the Human"
- the human asks to stop: score the step in flight, write `CLIMB.md`, report

**Disputes.** When anyone finds the measure rewards what the goal doesn't
want, or misses a guard it needs, pause; the human decides. A changed
measure is re-frozen with `--reason` and re-baselined, and the log starts a
new section: scores across it aren't comparable.

**Resuming.** Read `CLIMB.md` in `.harness/issues/<ISSUE>/`, check
`repos/<repo>` is at the best commit, and continue. Spent budget stays
spent: going past it needs the human's go-ahead.

## Allowed Commands

- `mahler task`, `mahler linear-template task`, `mahler check`,
  `mahler capacity`, `mahler decide`
- `mahler acceptance freeze|run` for the climb's issue, as above
- `git -C <worktree> reset --hard <sha>` in the climb worktree and tester
  worktrees, only as Score describes and only while no sub-agent works in
  them; `git -C <worktree> branch` to cut a checkpoint branch; read-only git
- launching testers, climb-step and checkpoint conductors, and read-only
  explore agents
- the merge skill's commands, only under *PRs the composer merges*

Required policies: judgment, interview, issue-selection,
sub-agent-delegation, risk, verification, merge, workspace-safety, handoff.

## CLIMB.md Template

```md
# Climb: <goal in a few words>

- Task: <ISSUE>; risk <level>: <reason>
- Climb branch: <branch> in repos/<repo>, from <base>

## Goal

## Measure

- Form: tests | eval; score: <what>, <higher | lower> is better
- Target: <score | none>; margin: <n>
- Guards: <list>; gaming risks: <list>
- Frozen: tests/<repo> at <sha>; holdout: <worktree at sha | none>
- Baseline: <score>, spread <n> over <k> runs

## Constraints

- Budget: <steps> / <hours>, started <time>; plateau: <n>
- Step tier: <tier> → <tier>; checkpoints: <rule>
- Landing: branch only | PRs, human merges | PRs, composer merges
- Check-ins: <rule>; human away: <yes | no>
- Scope fences: <paths>

## Best: <sha>, score <score>, step <n>

## Steps

| # | Idea | Tier | Commit | Score | Guards | Kept | Time | Note |
|---|---|---|---|---|---|---|---|---|

## Checkpoints

| # | Commit | Score | Held-out | Branch | PR | Status |
|---|---|---|---|---|---|---|

## Ideas

## Waiting on the Human

## Decisions
```
