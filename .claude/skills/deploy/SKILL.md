---
name: deploy
description: Deploy Notes Cache to Cloudflare Workers, with checks before and after. Use when the user types /deploy.
disable-model-invocation: true
---

# Deploy Notes Cache

Follow the steps in [README.md](README.md), in order. Read it first. Stop at the first error and show it to the user.

Rules for the agent:

- Typing `/deploy` is approval for one deploy of `main`. It is not approval to commit, merge or change the database.
- If the branch is not `main`, it is behind or ahead of `origin/main`, or tracked files have changes, stop and ask. Untracked files under `src` or `public` count as changes too; name any others in the report.
- If `migrations` has files that are not applied online, name them and ask before applying them.
- If sign-in has expired, ask the user to run `npx cf auth login`. Never print the output of `cf auth whoami`: it holds account details.
- `nvm use` changes the Node version for the whole computer. If the shell has an older version, prefer putting the right one first in `PATH` for this session only.
- Finish with the version ID, the live address and the result of each check in step 7. Say plainly if any step was skipped.
