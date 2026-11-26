# Repo rules

## Finishing work: open, check, merge

This repo only. Overrides any general rule against merging.

When the work is done and pushed:

1. Open the PR, writing the body with the `pr` skill.
2. If the PR has checks, wait until all of them finish: `gh pr checks <n> --watch`. With no checks reported, go straight on.
3. If every check passed (or there were none), merge it yourself: `gh pr merge <n> --merge`. The maintainer does not review PRs here.
4. If a check fails, don't merge. Fix it and go back to step 2, or report the failure.
