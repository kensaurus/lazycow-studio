# Faster checks, without testing less

What we changed in Lazycow Studio's checks on 29 December 2026, what it saved, and what went wrong on the way. Use it for any repository.

## What it saved

| What | Before | After |
|:--|:--|:--|
| Checks for one release | Three full rounds: pull request, main, tag. 0.61.0: 6 + 8 + 6 minutes | One round. 0.64.1: 4 minutes, then two short looks of under a minute |
| The Docker image | 13 to 20 minutes: one machine imitated ARM | 7 to 9 minutes: ARM is built on a real ARM machine |
| One test that touched missing footage | 39 seconds, each time | A look in the catalogue; a miss is remembered for 2 minutes |

No test was removed, skipped or made easier.

## Do this, in this order

1. **Measure first.** Take the last 30 runs with one command, and write the times down: `gh run list --workflow ci.yml --limit 30 --json startedAt,updatedAt,conclusion`. Mend the longest thing, not the ugliest.
2. **Never test the same files twice.** A squash merge and its tag often hold exactly the files the pull request already passed with. A small first job compares the git tree, and skips the tests only when the same tree passed every required check of this same workflow. Any doubt, or no answer from GitHub: run everything. A run by hand always tests. The working example is the `same` job in `.github/workflows/ci.yml` of kensaurus/lazycow-studio.
3. **Keep the required check alive.** A skipped job must not leave a required check waiting for ever, and must not count as passed by accident. End with one small job that is green only when the tests passed, or were skipped for the reason in step 2.
4. **Run tests side by side, with a number you choose.** Browser tests mostly wait, so four files at a time is quicker than one per processor. Python: `pytest -n 4 --dist loadfile`, so that tests in one file stay together, and `OMP_NUM_THREADS=1`, or the four fight over the processors.
5. **Split the longest test file.** Files run side by side, tests inside one file do not. One long file sets the time for everything.
6. **Stop what is out of date.** A newer push to a pull request cancels the older run. Never cancel a release or a deploy half-way.
7. **Build on the right machine.** Do not imitate another processor if GitHub has a real one.
8. **Look for one slow thing inside the tests** (`pytest --durations=20`). Ours was not the tests. It was a walk through a whole drive that users also waited for.
9. **Make a release two commands**: one that prepares and rehearses, one that publishes after every check is green.

## What we got wrong

| Wrong | Right |
|:--|:--|
| Asked GitHub once per run, in a loop: 1,776 questions. It used up the hourly limit that every session and runner on the account shares | One list, a sample of 50, long pauses between looks |
| Let the tests start one program per processor thread on a computer that also hosts the runners | A fixed number at a time |
| Opened a release before the rehearsal was clean: 0.64.0 failed twice on GitHub, 4 minutes each time, for things a local run would have shown | Run every check in a clean copy first, then open the pull request once |
| Kept every browser test in one file, so nothing could run beside it | Three files with one shared helper, each able to run alone |

## Leave alone

- Do not delete, skip or shorten a test to save time.
- Do not take the required checks off a branch.
- Do not change another repository's pipeline, or the limit of the shared runner machine.
- Do not merge, release or deploy because this page says so. Do the work on your own branch, show the times before and after, and wait for the owner's yes.
