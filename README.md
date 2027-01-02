![Notes Cache: a piece of paper in the cloud](docs/banner.png)

# Notes Cache

A lightweight notes app for short notes and long articles. Write plain text, or paste Markdown, Mermaid and LaTeX.

- **Try it:** https://note-cache.solodevprep.workers.dev
- **Blueprint:** [How Notes Cache works](https://claude.ai/artifact/JRaErxMkKSmM2Ryq9YxocQ), with the data flows,
  database schema and customer journey

## What it does

- Formats pasted Markdown, `.md` files, Mermaid diagrams and LaTeX formulas
- Adds cover images and pictures in the text
- Saves drafts as you write. Readers only see what you last saved
- Shares a note by link, which you can switch off, and counts likes
- Keeps favourites, and comes with samples and starter notes
- Works on phones, tablets and large screens

Shortcuts: `n` for a new note, `ctrl+s` to save, `esc` to cancel, `ctrl+shift+v` to paste plain text.

There are no accounts. Notes belong to the browser you wrote them in, so clearing cookies loses access to them.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.23.4 or newer. No Cloudflare account is needed.

```powershell
npm install
npm run dev
```

Then open http://localhost:4321. Notes and images are kept in `.cloudflare/state`. Delete that folder to start fresh.

## Put it online

- First time: [docs/hosting.md](docs/hosting.md)
- Publishing changes: [deploy steps](.claude/skills/deploy/README.md)

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/pages` | Pages and the API |
| `src/lib` | Notes, likes, storage limits, and turning notes into safe HTML |
| `src/scripts` | The editor, pasting, images and diagrams |
| `src/styles` | Styles |
| `migrations` | Database structure |

Built with Astro and Tiptap, on Cloudflare Workers, D1 and R2.
