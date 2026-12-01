# Repository instructions

## Mandatory immediate atomic commits

- Before editing, inspect Git status and identify any pre-existing user changes. Never stage or overwrite unrelated work.
- Make exactly one independently meaningful edit at a time. As soon as that edit is made, review its diff, run a targeted check when practical, stage only that edit, and commit it immediately, before making another edit or moving to the next task. Do not accumulate changes until a feature, batch, or session is finished.
- Every commit must contain exactly one changed file, including tests and documentation. No exceptions for coupled feature changes: commit each file separately in dependency order, using explicit single-file staging. Run targeted checks appropriate to each file and full integration checks when dependencies are in place. Never bundle multiple files in one commit.
- Use descriptive Conventional Commit messages (feat, fix, refactor, docs, test, chore, style). Never amend, squash, rebase, or force-push without explicit user authorization.
- If a check fails, resolve the issue as part of the current atomic edit before committing. If committing is blocked by permissions, Git identity, hooks, or other errors, stop before additional edits and report the blocker.
- Do not use blanket staging after the initial baseline; use explicit paths or selected hunks. Check the commit result and worktree status after every commit.
- No remote repository creation or push unless explicitly requested. This is a private learning project.

The initial commit establishes the pre-existing unversioned application as a baseline. This is the only exception to the one-edit-per-commit policy.
