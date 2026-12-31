# Putting Notes Cache online

The local version works. This guide takes it to a first public version on Cloudflare, which is what the app is already built for. Do the steps in order and tick them off.

**You need:** a Cloudflare account, a payment card for image storage (the free amount costs nothing), and about an hour.

## Where you are now

Updated Dec 31, 2026. The database, the image storage and the safety changes are ready, and the practice deploy passes. **The app is not online yet.**

**Do these next:**

1. Finish the boxes still open in steps 1 and 2: switch Node, and decide about the public code and the email.
2. If you want your own domain, read step 6 before you invite anyone.
3. Update the online tables, then deploy (step 4). The order matters.
4. Test on your computer and phone (step 5).

## 1. Get ready

- [ ] **Switch to the new Node.** Version 22.23.4 is installed, but 22.22.0 is still the one in use. Open PowerShell **as administrator**, or Windows answers "Access is denied":

  ```powershell
  nvm use 22.23.4
  node -v
  ```

  It must print `v22.23.4`. Then reopen your normal terminal.

- [x] **Keep a history of the code.** It is on GitHub.

- [x] **Save the newest changes to GitHub.** The database ID and the safety changes are there. For later changes:

  ```powershell
  git add .
  git commit -m "Say what changed"
  git push
  ```

- [ ] **Decide if the code should be public.** Anyone can read the GitHub repository now. To hide it: Settings > General > Danger Zone > Change visibility.

  Your local notes and images are in `.cloudflare`, which is left out on purpose.

- [x] **Check the app.** Both must finish without errors.

  ```powershell
  npm install
  npm run check
  npm run build
  ```

## 2. Make it safe for strangers

This comes before the first deploy, because anyone who finds the address can write notes and upload images without an account.

- [x] **Lower the image limit from 1 GB to 10 MB.** Set in `src/lib/limits.ts`.
- [x] **Limit how often one visitor can write.** Per minute: 10 image uploads, 60 saves and other note changes, 10 new notes, 30 likes. The numbers are in `cloudflare.config.ts` and the check is in `src/lib/http.ts`.

  Visitors are told apart by internet address, because a cookie is easy to throw away. People on the same network share one allowance. If a class or an office gets "Too many requests", raise the numbers. Cloudflare counts roughly, and separately in each of its locations.
- [x] **Stop the storage from filling up.** One visitor can add 100 notes, and 200 images or 200 MB of them, in a day. Uploads stop when all images together reach 9 GB, just under the free 10 GB, and new notes stop when the database reaches 400 MB. The numbers are in `src/lib/limits.ts` and the check is in `src/lib/storage.ts`.
- [x] **Delete images with their note.** An image goes when none of its owner's notes show it any more. If someone else put its address in their own note, it disappears there too.
- [x] **Add a way to report a shared note.** Shared pages have a "Report this note" link that opens an email.
- [x] **Tell people their notes live in one browser.** The Notes page says so.
- [x] **Check the app against the OWASP Top 10.** Done on Dec 31, 2026, with test attacks on a local copy. Fixed:
  - Pages now tell the browser to run only the app's own scripts, and not to open inside other sites (`src/middleware.ts`)
  - Pictures no longer carry the cookie that proves who owns a note
  - Photos lose their hidden details, such as where they were taken, before upload
  - Requests that are too large are stopped early
  - The owner cookie is harder to tamper with on HTTPS, and is renewed on each visit
  - Errors and refused requests are logged, without share links or cookies
  - Packages with known security holes are replaced by fixed versions (`overrides` in `package.json`), and `npm audit` finds none. Run it again now and then
- [ ] **Decide about your email.** It is in the footer of every page and in the report link, so expect spam. To use another address, change it in `src/lib/contact.ts`.

## 3. Set up Cloudflare

- [x] **Sign in.** This opens your browser. The sign-in is kept in a plain text file on this computer; `npx cf auth logout` removes it.

  ```powershell
  npx cf login
  npx cf auth whoami
  ```

- [x] **Turn on R2,** the image storage: open R2 in the [Cloudflare dashboard](https://dash.cloudflare.com) and complete the checkout. Your images are in the bucket `note-cache-images`.

- [x] **Create the database and the image storage.** `apac` means Asia Pacific. Use the area closest to your readers: `apac`, `oc`, `weur`, `eeur`, `wnam` or `enam`.

  ```powershell
  npx cf d1 create --name note-cache --primary-location-hint apac
  npx cf r2 buckets create --name note-cache-images --location-hint apac
  ```

- [x] **Save the database ID** that the first command prints. It has replaced `00000000-0000-4000-8000-000000000001` in **both** `cloudflare.config.ts` and `scripts/db.mjs`.

  Your local notes list looks empty after this, because local notes are stored under the old ID. They are not deleted: put the old ID back in both files to see them. They also do not move online, so copy across any you want to keep.

- [x] **Create the tables online.** Use your real ID.

  ```powershell
  npx cf d1 migrations apply YOUR-DATABASE-ID
  ```

  This was done for `0001_init.sql`. `0002_image_storage.sql` is newer, and is the first box of step 4.

## 4. Deploy

- [x] **Practise.** Passed on Dec 31, 2026, with the database, image storage and limits connected.

- [ ] **Update the online tables.** Do this before the deploy: without the new tables, saving new notes and adding images fail.

  ```powershell
  npx cf d1 migrations apply 6a6fd7f8-7a4e-4fb3-872f-69e35956d659
  ```

- [ ] **Deploy.**

  ```powershell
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
- [ ] "Report this note" on the phone opens an email with the link in it
- [ ] Stop sharing, and the link shows "not available"
- [ ] Delete the note. It is gone from the list, and the address of its image shows "Not found" in a private window
- [ ] An image over the limit is refused with a clear message
- [ ] In Chrome, F12 > Application > Cookies shows `__Host-nc_guest` with HttpOnly and Secure ticked

Watch for errors while you test:

```powershell
npx cf observability tail --worker note-cache
```

Before you share the address:

- [ ] Set a billing alert in the Cloudflare dashboard, under Notifications. Uploads stop before the free storage is used up, so this is a second safety net.
- [ ] Turn on two-factor sign-in for Cloudflare and GitHub.
- [ ] Run `npx cf auth logout` when you finish deploying. The saved sign-in can change almost everything in the account.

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
2. **Clean-up of images that were never saved in a note,** such as one added and removed again while writing. They take up storage until the owner deletes all notes
3. **A privacy page** that says what is stored and how to have it removed
4. **Search,** once people have enough notes to need it
