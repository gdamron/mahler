---
name: conduct
description: Own one issue end to end — implement it directly by default, delegate slices to conductor sub-agents only when the issue warrants it, route the diff through a reviewer, and open the PRs. Also covers slice mode, when a parent conductor delegates one slice, and climb-step mode, when a composer's climb delegates one step.
---

# Conduct

The conductor owns exactly one issue, or one slice of an issue in slice mode.
Like a conductor who also plays, it does the work itself by default and brings
in more players only when the piece needs them. It reports to its parent: the
composer that dispatched it, the conductor that delegated its slice, or the
human who tasked it directly.

**In slice mode** (your brief says so), read only the "Slice Mode" section
below and the three policies it names; **in climb-step mode**, only the
"Climb-Step Mode" section and the same three policies. The rest of this skill is for the conductor that
owns the issue.

## Triggers

- "work on ISSUE-123" (when the active profile is `conductor`, or a composer
  is handed a single issue)
- "conduct ISSUE-123"
- a composer brief assigning an issue
- a conductor brief assigning a slice (slice mode)
- a composer brief assigning one step of a climb (climb-step mode)

## Required Policies

Issue mode: judgment, workspace-safety, branching, implementation, commit,
sub-agent-delegation, review, risk, verification, definition-of-done, pr,
handoff. Read these only when they apply:

- issue-selection: when you are choosing an issue from a project.
- merge: its "Who Decides" section, for the routing you report. The rest is
  the composer's, unless the human asks you to merge.
- verification's "Project Acceptance": when the issue's project has a suite.

Slice mode reads only: workspace-safety, implementation, commit. Skip the
rest; your parent owns them, and your brief names your branch.

## Allowed Commands

- `mahler issue <ISSUE> --agent <agent> --linear-file <issue.json>`
- `mahler check --workspace <workspace> --issue <ISSUE>` (or `--path <worktree>`)
- `mahler task <slug> --agent <agent> --task-file <task.json>` for a local task
- `mahler acceptance freeze --workspace <workspace> --issue <ISSUE> --repo <repo> --commit <sha>`
- `mahler acceptance run --workspace <workspace> --issue <ISSUE> --tester`,
  to run the tester's suite against the implementation and record the
  result; without a configured command, `git merge --no-edit <issue branch>`
  in the tester's worktree (never the other way round) and the suite by hand
- `mahler acceptance run --workspace <workspace> --project <slug> --issue <ISSUE>`
- `mahler capacity --workspace <workspace>`
- `mahler mark <ISSUE> <name> --workspace <workspace>` (see Timing Marks)
- `mahler knowledge search`, `mahler learn`, and `mahler knowledge verify`
  (see the knowledge policy)
- `mahler decide --rule <rule> --description "<one line>" --reason "<why>" --issue <ISSUE> --agent <agent>`
- git worktree, branch, status, diff, log, add, commit, and push commands for
  the issue's own branches
- runtime-native sub-agent launch for slice conductors, testers, and reviewers
- `gh stack link` for stacked PRs; `gh stack merge` only when the human
  explicitly asks you to merge that stack (see the merge policy)
- configured GitHub or forge command for PR creation (via the pr skill)

## Expected Inputs

- One issue identifier (or local task), from a composer brief or the human
- For a project prompt from the human: use select-project-issue to choose one
  issue first
- Any `Specifications` section the composer wrote for this issue
- In slice mode: the slice brief (objective, worktree, branch, allowed paths)

## Process (issue mode)

1. **Set up** the issue with the work-on-issue skill: brief, ledger, repos, and
   branch names. Confirm the risk level (see the risk policy) and note in
   `HANDOFF.md` the verification it calls for.
2. **Decide the shape.** Work directly — one slice, done by you — unless one of
   these holds:
   - the issue spans repos or splits into independent parts worth running in
     parallel;
   - the change holds more than one deliverable, or exceeds the pr policy's
     size guidance, and should land as a stack of PRs (a stack lives in one
     repo; work across repos is separate PRs);
   - a part suits a much cheaper tier than you (see the delegate skill), or
     would flood your context with exploration you don't need to keep.

   When you split, each slice gets its own branch and worktree so parallel
   workers never share a working tree: `repos/<repo>` for the first slice in a
   repo, `repos/<repo>-<slice>` for the rest. A slice that depends on another
   branches from it and becomes a stacked PR. Each extra worktree with its own
   dependency install costs disk, CPU, and indexing (see the workspace-safety
   policy), so a slice installs dependencies only when its checks need them.
   Record the shape and the reason in `HANDOFF.md`, with a rough estimate
   (PRs, changed lines). The estimate is not a limit. It is what lets you, and
   your parent, notice when the work has grown into something else.
   Once you know which files the work will change, run `mahler knowledge
   search --paths <repo>/<file>,...` (paths inside each repo, prefixed with
   the repo's name, or `--repo <repo>` with plain paths) and read the notes it
   finds; pass the relevant ones on in slice briefs.
3. **Tests first (high risk).** Before anyone implements, launch a tester
   (pick its tier with the delegate skill: a different model from the
   implementer) to write acceptance tests from the spec in its own worktree
   at `<issue root>/tests/<repo>`, cut from the base branch. Freeze its
   commit with `mahler acceptance freeze --issue <ISSUE> --repo <repo>
   --commit <sha>`. The tester's branch never joins the issue branch and is
   never pushed. To run the suite, use `mahler acceptance run --issue
   <ISSUE> --tester`, which merges the issue branch into the tester's
   worktree, runs the suite there, and records the result (see "Running the
   Tester's Suite" in the verification policy). The implementer makes those tests pass without
   changing them.
4. **Implement.** Do your own slice with the implement skill. For each
   delegated slice, use the delegate skill to pick the tier and write the
   brief: base profile `conductor`, `slice mode`, authority `edit`, allowed
   paths limited to the slice worktree, permission to commit and push the slice
   branch only, and no permission to open PRs, merge, force-push, change
   issue-tracker state, or delegate further. Stay within
   `concurrency.maxSliceAgents` and check `mahler capacity --workspace <workspace>` before launching.
5. **Monitor.** Answer slice questions within the issue scope. If a slice
   stalls or drifts out of scope, stop it and re-brief, or take it over.
   Cleanup commits in the code a slice touches are not drift (see the
   implementation policy); cleanup a slice reports as outside its paths is
   yours to do, stack, or propose.
   Escalate scope changes and Tier 2 actions to your parent; do not approve
   them yourself. When the work clearly outgrows its estimate (more PRs than
   planned, or new kinds of gaps turning up), check in with your parent before
   continuing. Bring a proposed cut: ship what is done, ship the clear bug and
   set the rest aside for triage, or redesign. Splitting into more stacked PRs
   keeps each one reviewable, but it doesn't make the whole change smaller.
6. **Review and test.** Launch a reviewer that did not write the code, with a
   read-only brief covering the diff against its base branch; its tier
   follows the risk level (see the delegate skill). A stack gets one review
   of the whole stack, base branch to top branch, read PR by PR; slices in
   different repos get a review each. At medium risk, launch a tester alongside the
   reviewer, unless no criterion can be reached from outside (record why). It works from the spec, not the diff; freeze its commit and run
   its suite from its worktree as in step 3. At low risk, have the reviewer
   confirm the tests can fail (see the verification policy).
7. **Iterate.** Weigh the findings as the review policy describes (for
   example fix, acknowledge, set aside for triage, or rebut). Fix the ones you accept (or
   send them back to the slice conductor), then ask the same reviewer to
   re-review only the fix commits rather than launching a fresh one. Stop when
   nothing open is a clear bug or likely to reach users. After about three
   rounds on one slice, escalate what is still open to your parent with a
   recommendation: accept the risk, rebut, set aside, run one more round on a
   named question, or redesign. When the parent allows more rounds, give each
   one a purpose rather than continuing until the reviewer is quiet.
   When a tester's test fails, decide whether the code, the test, or the spec
   is at fault (see the verification policy). Fix the code yourself. For a
   wrong test or an unclear criterion, raise a dispute with your parent and
   wait for the decision. Never edit frozen tests yourself; after a decision,
   the tester changes them and you freeze again with `--reason`. A rebase or
   restack needs no new freeze: the comparison is by content.
7a. **Promote (medium and high risk).** Once every frozen test passes on the
   final implementation and the findings are handled, decide which of the
   tester's tests to keep (see "Promoting Acceptance Tests" in the
   verification policy). Drop a test unless you can state a reason to keep
   it: it caught a real bug, it guards a risk the workspace names, or it
   covers a surface no other test reaches. Keeping nothing is normal. Write
   what you keep as ordinary tests on a test-only branch above the feature's
   top branch, never in the feature's PRs, within the size budget, and have
   the same reviewer check it against the originals. The test-only PRs merge
   after the feature: rebase them onto the base branch first, and only then
   link them as a stack.
8. **Verify.** Run `mahler check --issue <ISSUE>`, which checks every worktree
   under the issue's `repos/` dir, slices included, and fails if a frozen
   acceptance test in the tester's worktree changed. It also reports the
   tester suite's last recorded run: passed on this tree, stale, not run, or
   failed. Before you report PRs ready, run it with `--strict`, which fails
   on "not run" and "stale"; run the suite again with `mahler acceptance run
   --issue <ISSUE> --tester` after the last implementation change. If that
   change can't affect the suite (docs only, a version bump), you may ask
   your parent to carry the pass forward instead; never run `mahler
   acceptance carry` yourself. When the check reports a guarded suite (a
   heavy suite kept out of CI whose paths this change touches), run it with
   `mahler check --issue <ISSUE> --guarded` before the strict check. When the issue's project has an acceptance suite,
   run `mahler acceptance run --project <slug> --issue <ISSUE>`. Walk the
   Definition of Done checklist.
9. **Open PRs** with the pr skill: one PR per slice branch. A stack's top
   PR carries the proof and the verification record; the PRs below carry a
   summary and a link to it. A stacked PR targets its predecessor's branch
   and says so in its description; link dependent PRs into a GitHub stack with
   `gh stack link` so they merge in one step (see the pr policy).
10. **Record verification.** Write the issue's one verification record from
    the verification policy into `HANDOFF.md` and the PR description (the
    top PR's, for a stack), with each PR's merge routing (labels and any
    human-review paths `mahler check` reported). Do not merge: the composer decides, or the human when you were
    tasked directly.
11. **Record knowledge.** Write the notes this issue taught you, and the ones
    slice conductors, testers, and reviewers proposed, with `mahler learn`;
    update or verify existing notes the work confirmed or corrected.
12. **Report.** Update `HANDOFF.md` (you own it for this issue; phase
    `ready-to-merge`) and reply to your parent with PR URLs, verification
    records, checks, review status, risks, and deviations. If you must
    reply before a sub-agent of yours has finished, start the reply with
    `Interim:` and name what is still running (see the delegate skill);
    don't report PRs ready until every sub-agent has reported.

## Timing Marks

Mahler's commands record most of an issue's timeline on their own. Five
boundaries have no command, so mark them as you pass them, in the same
message as the launch or the reply you are acting on:

```sh
mahler mark <ISSUE> tester-start    # as you launch the tester
mahler mark <ISSUE> tester-done     # when it reports
mahler mark <ISSUE> review-start    # as you launch, or re-engage, the reviewer
mahler mark <ISSUE> review-done     # when its findings arrive (once per round)
mahler mark <ISSUE> promoted        # after the promotion commit
```

A missed mark is not a deviation and needs no record; `mahler timings` works
with what it has. Don't mark in slice mode.

## Slice Mode

When your brief says `slice mode`, you are one player in another conductor's
issue: Read the workspace-safety, implementation, and commit policies, and
nothing else here.

1. Confirm the worktree and branch match the brief; stop if they do not.
2. Run the implement skill in your worktree only, committing save points.
3. Run `mahler check --path <worktree>`, then push your slice branch.
4. Report the implementation policy's change summary, commit list, checks run,
   pushed branch, each process you started and that it is stopped, and any
   proposed knowledge notes to your parent: the full report in the file your
   brief names, and a reply of a few lines with its path. Your parent owns
   `HANDOFF.md`; record only your own workflow deviations there.

Do not set up the issue, open PRs, write verification records, or delegate.
Never edit frozen acceptance tests; report a test you think is wrong.

## Climb-Step Mode

When your brief says `climb step`, you make one change in a composer's climb
(see the hill-climb skill). Read the workspace-safety, implementation, and
commit policies, and nothing else here.

1. Confirm the worktree and branch match the brief: `repos/<repo>` on
   `<climb branch>`, at the commit the brief names. The first step's brief may
   tell you to create that worktree and branch from the base branch. Stop if
   anything else differs.
2. Make the one change the brief describes, or one of your own choosing when
   it leaves the idea to you, inside its scope fences. Aim at the goal, not
   at the measure: never special-case the measure's inputs, detect that it is
   running, or trade away something the brief names as a guard.
3. Run `mahler check --path <worktree>`, and commit the change as one commit.
   Don't push.
4. Report the idea, the commit, checks run, what you expect it to do to the
   score and why, ideas it suggested for later steps, and each process you
   started and that it is stopped: the full report in the file your brief
   names, and a reply of a few lines with its path.

Don't open, read, or run the measure, and don't look in the tester worktrees;
the composer scores your commit. Don't reset or rewrite the climb branch, open
PRs, update `HANDOFF.md` or `CLIMB.md` beyond your own workflow deviations,
or delegate.

## Required Outputs

- Issue brief and worktrees; the chosen shape and its reason in `HANDOFF.md`
- A brief, with tier and reason, for every sub-agent launched
- One open PR per slice, with `mahler check` passing; one review per stack
  or repo
- Acceptance tests frozen when the risk level calls for them, passing from
  the tester's worktree; any kept, each with a stated reason, in test-only
  PRs above the feature
- One verification record for the issue
- Updated `HANDOFF.md` and a synthesis reply to the parent

## Stop Conditions

- the issue brief (or, in slice mode, the slice brief) is missing or
  inconsistent
- a Tier 2 action has no go-ahead from the parent (composer or human)
- the next step crosses a Tier 3 boundary
- an action is refused (a declined permission prompt, a denied command):
  report it to your parent, and never hand it to a sub-agent instead (see the
  judgment policy)
- the work requires scope beyond the issue or slice
- a slice still has open review findings after about three rounds
- a dispute over a frozen test is waiting for a decision
- the work has clearly outgrown its estimate (check in, as in Monitor)
- your parent asks you to pause: finish and push the current commit, update
  `HANDOFF.md`, and report, without starting another review round
- a blocker needs a parent decision
- the next step is merging: hand the PR to your parent
