![Notes Cache: a piece of paper in the cloud](../../../docs/banner.png)

# Deploy Notes Cache

How to publish changes to https://note-cache.solodevprep.workers.dev. Follow the steps by hand, or type `/deploy` in
Claude Code.

Merging to `main` does **not** update the live site. Only step 6 does, and it uploads the files in your folder.

- First-time setup: [docs/hosting.md](../../../docs/hosting.md)
- How the app works: [blueprint](https://claude.ai/artifact/JRaErxMkKSmM2Ryq9YxocQ)

## Steps

Run these in PowerShell, in the project folder. Stop if a step shows an error.

1. **Use Node 22.23.4 or newer**

   ```powershell
   nvm use 22.23.4
   ```

2. **Get the merged code.** `git status` must show no changes you did not mean to publish.

   ```powershell
   git switch main
   git pull
   git status
   ```

3. **Check for mistakes.** It must end with 0 errors.

   ```powershell
   npm run check
   ```

4. **Practise.** This uploads nothing. Look for `--dry-run: exiting now.`

   ```powershell
   npx cf deploy --dry-run
   ```

5. **Update the online database**, only if `migrations` has a new file.

   ```powershell
   npx cf d1 migrations apply 6a6fd7f8-7a4e-4fb3-872f-69e35956d659
   ```

6. **Deploy.** Look for `Deploy complete`.

   ```powershell
   npx cf deploy
   ```

7. **Test the live site** in a private window.

   - Notes is empty and shows the welcome screen
   - Favourites shows the starter notes, and one opens
   - Your change is there

## If something goes wrong

| Problem | Fix |
| --- | --- |
| `Node.js ... is not supported by Astro` | Do step 1 again |
| Not signed in, or sign-in expired | `npx cf auth login` |
| Saving notes fails after a deploy | Do step 5 |
| Your change is not on the site | Check that it was merged, then start again from step 2 |
| The new version is broken | Cloudflare dashboard > Workers & Pages > note-cache > Deployments > last good version > Rollback. Notes are not affected |

On a shared computer, run `npx cf auth logout` when you finish.
