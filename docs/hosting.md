# Putting Notes Cache online

The local version works. This guide takes it to a first public version on Cloudflare, which is what the app is already built for. Do the steps in order and tick them off.

**You need:** a Cloudflare account, a payment card for image storage (the free amount costs nothing), and about an hour.

**Already checked on Dec 30, 2026:** the app builds and passes a practice deploy (`npx cf deploy --dry-run`). Nothing has been uploaded yet.

## 1. Get ready

- [ ] **Update Node.** Your computer has 22.22.0 and the app needs 22.23.4 or newer.

  ```powershell
  nvm install 22.23.4
  nvm use 22.23.4
  node -v
  ```

- [ ] **Keep a history of the code.** The folder has no Git history yet, so a mistake cannot be undone. Create an empty **private** repository on GitHub, then run:

  ```powershell
  git init -b main
  git add .
  git commit -m "Local MVP"
  git remote add origin https://github.com/YOUR-NAME/note-cache.git
  git push -u origin main
  ```

  Your local notes and images are in `.cloudflare`, which is left out on purpose.

- [ ] **Check the app.** Both must finish without errors.

  ```powershell
  npm install
  npm run check
  npm run build
  ```

## 2. Make it safe for strangers

Do this before the first deploy. Anyone who finds the address can write notes and upload images without an account.

- [ ] **Lower the image limit from 1 GB to 10 MB.** Change it in `src/lib/limits.ts`, both the number and the message. Cloudflare refuses uploads over 100 MB on its Free and Pro plans anyway, and a few 1 GB files would use up the free storage.
- [ ] **Limit how often one visitor can write.** Good starting limits per minute: 10 image uploads, 60 saves and drafts, 30 likes. Cloudflare has a rate limiter that can be added in `cloudflare.config.ts` and checked in `src/lib/http.ts`. This needs new code.
- [ ] **Add a way to report a shared note.** An email link on shared pages is enough to begin with.
- [ ] **Tell people their notes live in one browser.** Clearing cookies or changing device loses access to them. Say so on the Notes page.
- [ ] **Decide about your email.** It is in the footer of every page, so expect spam. A separate address for the app is easy to replace later.

## 3. Set up Cloudflare

- [ ] **Sign in.** This opens your browser.

  ```powershell
  npx cf login
  npx cf auth whoami
  ```

- [ ] **Turn on R2,** the image storage: open R2 in the [Cloudflare dashboard](https://dash.cloudflare.com) and complete the checkout.

- [ ] **Create the database and the image storage.** `apac` means Asia Pacific. Use the area closest to your readers: `apac`, `oc`, `weur`, `eeur`, `wnam` or `enam`.

  ```powershell
  npx cf d1 create --name note-cache --primary-location-hint apac
  npx cf r2 buckets create --name note-cache-images --location-hint apac
  ```

- [ ] **Save the database ID** that the first command prints. Put it in place of `00000000-0000-4000-8000-000000000001` in **both** `cloudflare.config.ts` and `scripts/db.mjs`.

  Your local notes list will look empty after this, because local notes are stored under the old ID. They are not deleted: put the old ID back in both files to see them. They also do not move online, so copy across any you want to keep.

- [ ] **Create the tables online.** Use your real ID.

  ```powershell
  npx cf d1 migrations apply YOUR-DATABASE-ID
  ```

## 4. Deploy

- [ ] **Practise, then deploy.**

  ```powershell
  npx cf deploy --dry-run
  npx cf deploy
  ```

  The address looks like `https://note-cache.YOUR-SUBDOMAIN.workers.dev`. If you have not picked a subdomain, set one in the dashboard under Workers & Pages. A new address can show errors for the first minute.

Run `npx cf deploy` again whenever you want to publish a change. If you added a file to `migrations`, apply it first.

## 5. Test the online version

Use your computer and a phone.

- [ ] The start page opens with all the samples, and the formulas and diagrams are drawn
- [ ] Write a note, wait for "draft kept", reload, and the draft is still there
- [ ] Save a note with a cover image and an image in the text
- [ ] Paste the Markdown, LaTeX and Mermaid examples from the samples
- [ ] Share a note and open the link on the phone. It opens, and a like is counted
- [ ] The phone cannot edit that note, and does not see it in its own list
- [ ] Stop sharing, and the link shows "not available"
- [ ] Delete the note, and it is gone from the list
- [ ] An image over the limit is refused with a clear message

Watch for errors while you test:

```powershell
npx cf observability tail --worker note-cache
```

Then share the address with 5 to 10 people you know before posting it publicly.

## 6. Use your own domain (optional)

- [ ] Add the domain to Cloudflare and wait until it shows as active.
- [ ] In `cloudflare.config.ts`, add a line under `name`, then deploy again:

  ```ts
  domains: ['notes.example.com'],
  ```

Do this **before** you invite people. Notes belong to a browser on one address, so moving to a new address later makes everyone's notes disappear from their list. Links to the old `workers.dev` address can also stop working.

## If something goes wrong

- **Bad deploy:** in the dashboard, open Workers & Pages > note-cache > Deployments, choose the last good version and select Rollback. This changes the code, not the notes.
- **Lost or damaged notes:** the database can go back to any minute in the last 7 days (30 on the paid plan). This also removes everything written since then.

  ```powershell
  npx cf d1 time-travel restore YOUR-DATABASE-ID --timestamp 2027-01-15T08:00:00Z
  ```

- **Images have no backup.** Deleting the storage loses them for good.

## What it costs

| Part | Free each month or day | When you pass it |
| --- | --- | --- |
| App (Workers) | 100,000 requests a day, 10 ms of processing each | Paid plan, from $5 a month |
| Notes (D1) | 5 million rows read and 100,000 written a day, 500 MB per database | Included in the paid plan, with higher limits |
| Images (R2) | 10 GB stored, 1 million writes and 10 million reads a month | Charged by use, so watch this one |

Start free. The likely first problem is the 10 ms of processing: saving a long note with many formulas may fail. If that happens, move to the $5 plan.

Prices and limits were read from Cloudflare's documentation on Dec 30, 2026. Check them again before you pay: [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/), [R2](https://developers.cloudflare.com/r2/pricing/).

## After launch

In this order:

1. **Accounts,** so people keep their notes when they change browser or device
2. **Clean-up of images** that no note uses, since they keep taking up storage
3. **A privacy page** that says what is stored and how to have it removed
4. **Search,** once people have enough notes to need it
