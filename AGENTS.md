# Repository instructions

## Mandatory immediate atomic commits

- Before editing, inspect Git status and identify any pre-existing user changes. Never stage or overwrite unrelated work.
- Make exactly one independently meaningful edit at a time. As soon as that edit is made, review its diff, run a targeted check when practical, stage only that edit, and commit it immediately, before making another edit or moving to the next task. Do not accumulate changes until a feature, batch, or session is finished.
- A single edit can be a tightly coupled patch across files only when separating it would leave the repository inconsistent; otherwise commit changes individually, including documentation edits. Prefer the smallest coherent commit and do not bundle unrelated fixes.
- Use descriptive Conventional Commit messages (feat, fix, refactor, docs, test, chore, style). Never amend, squash, rebase, or force-push without explicit user authorization.
- If a check fails, resolve the issue as part of the current atomic edit before committing. If committing is blocked by permissions, Git identity, hooks, or other errors, stop before additional edits and report the blocker.
- Do not use blanket staging after the initial baseline; use explicit paths or selected hunks. Check the commit result and worktree status after every commit.
- No remote repository creation or push unless explicitly requested. This is a private learning project.

The initial commit establishes the pre-existing unversioned application as a baseline. This is the only exception to the one-edit-per-commit policy.
