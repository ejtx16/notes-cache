# Notes Cache

A lightweight notes app for short notes and long articles. This is a local prototype.

## Run it

1. Install [Node.js](https://nodejs.org) 22.23.4 or newer.
2. In this folder, run `npm install` once.
3. Run `npm run dev`, then open http://localhost:4321.

Notes and images are kept on your computer in `.cloudflare/state`. Delete that folder to start fresh.
No Cloudflare account is needed.

## What works

- Notes with headings, lists, quotes, links, a cover image and images in the text
- Paste a README or any Markdown, copied as source or from the GitHub page, or drop in an `.md` file.
  Headings, lists, tasks, tables, code and images keep their format. `ctrl+shift+v` pastes plain text
- Mermaid diagrams and LaTeX, pasted with or without fences or `$` signs. Click a formula to edit it
- Autosaved drafts. Readers of a shared note only see what you last saved
- Reading pages with a reading time, and a contents menu on notes with headings
- Share links you can switch off, and likes with a count
- A start page of samples, including Markdown, LaTeX and Mermaid. Your own notes are under Notes
- A new fact, quote or tip drifts across the footer each minute. Edit them in `src/lib/facts.ts`
- Favourites, `n` for a new note, `ctrl+s` to save, `esc` to cancel

## Database schema

Notes and likes are in Cloudflare D1. The guest is a cookie and images are files in an R2 bucket. Three small
tables, not drawn here, look after storage: `images` (who added each file), `storage` (total size) and `usage` (today's limits). Only the link from likes to notes is enforced by the database.

```mermaid
erDiagram
  GUEST ||--o{ notes : owns
  GUEST ||--o{ likes : gives
  notes ||--o{ likes : gets
  notes }o--o{ IMAGE : shows
  notes {
    TEXT id PK
    TEXT owner_id "guest ID of the owner"
    TEXT title
    TEXT excerpt "first 160 characters"
    INTEGER words
    TEXT doc "saved content, as JSON"
    TEXT html "finished article"
    TEXT cover "image address"
    TEXT thumb "cover or first image"
    TEXT draft_title
    TEXT draft_doc
    TEXT draft_cover
    INTEGER has_draft "0 or 1"
    INTEGER starred "0 or 1"
    TEXT share_slug UK "empty when not shared"
    INTEGER created_at
    INTEGER updated_at "last save"
  }
  likes {
    TEXT note_id PK, FK "deleted with the note"
    TEXT guest_id PK
    INTEGER created_at
  }
```

## Customer journey

This follows how the app behaves today. It is not based on interviews with users.

```mermaid
flowchart LR
  subgraph Owner
    A[1 Arrive] --> B[2 Write] --> C[3 Save] --> D[4 Share]
    G[7 Return]
  end
  subgraph Reader
    E[5 Read] --> F[6 Like]
  end
  D -->|link| E
  F -->|like count| G
```

| Stage | Who | Does | Gets | Can get in the way |
| --- | --- | --- | --- | --- |
| 1 Arrive | Owner | Opens the start page and a sample | Finished example notes, with no sign-up | Notes belong to this one browser, which is easy to miss |
| 2 Write | Owner | Presses n or +, then types or pastes | Formatted text, and “draft kept” after a pause | Offline, the draft stays in this browser until the server answers |
| 3 Save | Owner | Presses Save | The finished reading page | A very long note is refused and has to be split |
| 4 Share | Owner | Opens the note menu and presses share | “Link copied” | Anyone who has the link can read the note |
| 5 Read | Reader | Opens the link | The saved note, with reading time and contents if it is long | If sharing was stopped, “This note isn’t available” |
| 6 Like | Reader | Presses the heart | The count goes up by one | No way to leave a comment |
| 7 Return | Owner | Opens Notes | Their notes, drafts, favourites and likes | Clearing cookies loses access to every note |

[docs/how-it-works.html](docs/how-it-works.html) has both as larger drawings, with the data flow diagrams
and flowcharts. Download it and open it in a browser.

## How it stays fast

- Formulas are drawn on the server and diagrams in the author's browser, once, when a note is saved.
  Readers download the finished page and about 4 KB of script. Notes saved before this was added are
  still drawn in the reader's browser: open and save one to store its drawings
- Styles travel inside the page, and each page gets only the ones it uses
- The notes list loads small copies of pictures. Pictures added earlier load at full size
- A note page that has not changed is not sent again, and Chrome gets a page ready when you rest on its link
- The editor shows the text at once, and loads the code for pasting, diagrams and formulas separately

## Screen sizes

Works from folded phones (280 px) to 4K screens, upright and sideways, with bigger buttons on touch screens.
`docs/screenshots/responsive` shows every page on 33 screens; the `overview-*.png` files put them side by side.

## Not built yet

- Accounts: each browser is its own guest, so clearing cookies loses access to your notes
- Share links open only on this computer until the app is online
- Search, tags, and clean-up of images that were never saved in a note

## Putting it online

Follow [docs/hosting.md](docs/hosting.md), step by step. When you run locally, the database id in
`scripts/db.mjs` must match the one in `cloudflare.config.ts`.

## Where things are

- `src/pages`: pages and the API
- `src/lib/notes.ts`: note and like queries
- `src/lib/library.json`: the built-in notes on the Favourites page, the same for every visitor
- `src/lib/storage.ts`: daily limits, and deleting images with their note
- `src/lib/render.ts`: turns editor content into safe HTML
- `src/scripts/editor.ts`: the editor, drafts and images
- `src/scripts/rich.ts`: draws diagrams, and formulas in the editor
- `src/styles`: shared, text, reading page and editor styles
- `migrations`: the database structure
