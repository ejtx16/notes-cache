import { Editor } from '@tiptap/core';
import CodeBlock from '@tiptap/extension-code-block';
import Image from '@tiptap/extension-image';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import Placeholder from '@tiptap/extension-placeholder';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import StarterKit from '@tiptap/starter-kit';
import { formulas } from './formulas';
import { sizes, uploadImage } from './images';
import { diagramImage, diagramSvg } from './rich';
import { confirmBox, send, toast } from './ui';

interface Content { title: string; cover: string | null; doc: any }

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const data = JSON.parse($('#note-data').textContent!) as Content & { id: string; saved: boolean; hasDraft: boolean };
const api = `/api/notes/${data.id}`;
const backupKey = `nc.draft.${data.id}`;
const titleEl = $<HTMLInputElement>('#title');
const statusEl = $('#status');
const fileEl = $<HTMLInputElement>('#file');
const linkForm = $<HTMLFormElement>('.link-form');
const linkInput = linkForm.querySelector('input')!;

// A copy left in this browser means the last edits never reached the server.
let start: Content = data;
let dirty = data.hasDraft;
let recovered = false;
try {
  const backup = JSON.parse(localStorage.getItem(backupKey) ?? 'null');
  if (backup?.doc) {
    start = backup;
    dirty = recovered = true;
  }
} catch {}
let cover = start.cover;

// A Mermaid code block shows its drawing underneath while it is being edited.
const DiagramBlock = CodeBlock.extend({
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      const pre = document.createElement('pre');
      const contentDOM = document.createElement('code');
      const view = document.createElement('div');
      view.className = 'diagram';
      view.contentEditable = 'false';
      pre.appendChild(contentDOM);
      dom.appendChild(pre);
      let timer: number | undefined;
      let drawn = '';
      const draw = (code: string) => {
        if (code === drawn) return;
        drawn = code;
        clearTimeout(timer);
        timer = window.setTimeout(async () => {
          try {
            const img = await diagramImage(code);
            if (code === drawn) view.replaceChildren(img);
          } catch (err) {
            if (code === drawn) view.textContent = `Diagram cannot be drawn yet: ${(err as Error).message.split('\n')[0]}`;
          }
        }, 400);
      };
      const isDiagram = node.attrs.language === 'mermaid';
      if (isDiagram) {
        dom.appendChild(view);
        draw(node.textContent);
      }
      return {
        dom,
        contentDOM,
        update(next) {
          if (next.type !== node.type || (next.attrs.language === 'mermaid') !== isDiagram) return false;
          if (isDiagram) draw(next.textContent);
          return true;
        },
        ignoreMutation: (m) => m.type !== 'selection' && !contentDOM.contains(m.target),
        destroy: () => clearTimeout(timer),
      };
    };
  },
});

// File names such as README.md look like web addresses, since .md is a real ending.
const FILE_NAME = /^[^/]+\.(?:md|sh|py|rs|pl|ps|cc|so|zip|mov)$/i;

// The server sent the words as plain HTML. The editor now takes their place.
$('#editor').textContent = '';
const editor = new Editor({
  element: $('#editor'),
  content: start.doc,
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      link: { openOnClick: false, defaultProtocol: 'https', protocols: ['mailto'],
        shouldAutoLink: (url) => /^[a-z][a-z0-9+.-]*:/i.test(url) || (!FILE_NAME.test(url) && !/^[\d.]+$/.test(url) && url.includes('.')),
      },
      codeBlock: false,
    }),
    // Only images stored by this app; ones pasted from other sites are dropped.
    Image.extend({ parseHTML: () => [{ tag: 'img[src^="/img/"]' }] }),
    TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right', 'justify'] }),
    TableKit.configure({ table: { renderWrapper: true } }),
    TaskList,
    DiagramBlock,
    ...formulas(openMath),
    TaskItem.configure({ nested: true }),
    Placeholder.configure({ placeholder: 'Start typing…' }),
  ],
  editorProps: {
    attributes: { class: 'prose', 'aria-label': 'Note text', role: 'textbox', 'aria-multiline': 'true' },
    handlePaste: (_v, e) => pasteFrom(e.clipboardData),
    handleDrop: (view, e, _s, moved) => {
      const at = view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos;
      return !moved && takeFiles(e.dataTransfer?.files, at);
    },
  },
  onUpdate: changed,
  onTransaction: () => requestRefresh(),
});

/* ---- drafts: this browser first, then the server after a pause ---- */

let version = 0;
let closing = false;
let backupTimer: number | undefined;
let draftTimer: number | undefined;
let queue: Promise<unknown> = Promise.resolve();

const content = (): Content => ({ title: titleEl.value, cover, doc: editor.getJSON() });
// Requests run one at a time, so a slow draft can never land after a Save.
const enqueue = <T,>(job: () => Promise<T>): Promise<T> => {
  const next = queue.then(job, job);
  queue = next.catch(() => {});
  return next;
};

function backup() {
  try {
    localStorage.setItem(backupKey, JSON.stringify(content()));
  } catch {} // full or blocked: the server draft still covers it
}

function changed() {
  if (closing) return;
  version++;
  dirty = true;
  statusEl.textContent = 'writing…';
  clearTimeout(backupTimer);
  clearTimeout(draftTimer);
  backupTimer = window.setTimeout(backup, 400);
  draftTimer = window.setTimeout(pushDraft, 1500);
}

function pushDraft() {
  return enqueue(async () => {
    if (closing) return;
    const sent = version;
    try {
      await send('PUT', `${api}/draft`, content());
      if (sent !== version || closing) return;
      clearTimeout(backupTimer);
      localStorage.removeItem(backupKey);
      statusEl.textContent = `draft kept · ${words()}`;
    } catch (err) {
      backup();
      statusEl.textContent = `draft kept in this browser only: ${(err as Error).message}`;
      if (sent === version) draftTimer = window.setTimeout(pushDraft, 10_000);
    }
  });
}

function words() {
  const text = editor.getText().trim();
  const n = text ? text.split(/\s+/).length : 0;
  return `${n.toLocaleString()} ${n === 1 ? 'word' : 'words'}`;
}

function stop() {
  closing = true;
  clearTimeout(backupTimer);
  clearTimeout(draftTimer);
}

let uploads = 0;

/** Drawings go with the note, so readers get a picture and not a diagram library. */
async function drawnDiagrams() {
  const codes = new Set<string>();
  editor.state.doc.descendants((n) => void (n.type.name === 'codeBlock' && n.attrs.language === 'mermaid' && codes.add(n.textContent)));
  const late = new Promise<null>((done) => setTimeout(done, 5000, null)); // a slow drawing must not hold up a save
  const all = await Promise.all([...codes].map(async (code) => ({ code, svg: await Promise.race([diagramSvg(code).catch(() => null), late]) })));
  return all.filter((d) => d.svg);
}

async function save() {
  if (closing) return;
  if (uploads) return toast('Wait for the image to finish uploading');
  stop();
  try {
    const diagrams = await drawnDiagrams();
    await enqueue(() => send('PUT', api, { ...content(), diagrams }));
    localStorage.removeItem(backupKey);
    sessionStorage.setItem('nc.toast', 'Saved');
    location.replace(`/n/${data.id}`);
  } catch (err) {
    closing = false;
    toast((err as Error).message, 5000);
    if (dirty) changed();
  }
}

async function cancel() {
  if (closing) return;
  if (dirty) {
    if (!(await confirmBox('Discard your unsaved changes?', 'Discard'))) return;
    stop();
    try {
      await enqueue(() => send('DELETE', `${api}/draft`));
    } catch (err) {
      closing = false;
      return toast((err as Error).message);
    }
    localStorage.removeItem(backupKey);
  }
  location.replace(data.saved ? `/n/${data.id}` : '/notes');
}

addEventListener('pagehide', () => {
  if (dirty && !closing && statusEl.textContent === 'writing…') backup();
});

/* ---- images ---- */

// Ctrl+Shift+V pastes the text exactly as it is.
let plainPaste = false;
document.addEventListener('keydown', (e) => (plainPaste = e.shiftKey), true);

// Reading Markdown, Mermaid and LaTeX needs its own code, fetched once the editor is ready.
const loadPaste = () => import('./paste');

function pasteFrom(data: DataTransfer | null) {
  if (!data) return false;
  if (takeFiles(data.files)) return true;
  if (plainPaste || editor.isActive('codeBlock')) return false;
  const html = data.getData('text/html');
  const text = data.getData('text/plain');
  if (html.includes('data-pm-slice')) return false; // copied from this editor
  if (!html && !/[^\p{L}\p{N}\s.,;:'"!?()-]|^\s*(?:-|\d+[.)]) |\n/mu.test(text)) return false; // a few plain words
  convertPaste(html, text);
  return true;
}

async function convertPaste(html: string, text: string) {
  uploads++; // a save waits for the paste
  try {
    const { hasStructure, textToHtml } = await loadPaste();
    if (html && hasStructure(html)) return await insertHtml(html, true);
    const converted = await textToHtml(text);
    if (converted) return await insertHtml(converted);
  } catch (err) {
    console.error(err); // the words still go in, below
  } finally {
    uploads--;
  }
  if (html) editor.view.pasteHTML(html);
  else editor.view.pasteText(text);
}

// Pasting next to existing words would melt a leading heading or list into them,
// so such content gets an empty line of its own first.
function pasteBlocks(html: string) {
  if (/^\s*<(?!p[\s>]|a[\s>]|strong|em|b>|i>|code|span)[a-z]/i.test(html)) {
    const chain = editor.chain().focus().deleteSelection();
    const { $from } = editor.state.selection;
    if ($from.parent.isTextblock && $from.parent.content.size) {
      const after = $from.parentOffset < $from.parent.content.size;
      chain.splitBlock();
      if (after) chain.splitBlock().command(({ tr, commands }) => commands.setTextSelection(tr.selection.from - 2));
      chain.setParagraph();
    }
    chain.run();
  }
  editor.view.pasteHTML(html);
}

async function insertHtml(source: string, fromPage = false) {
  const { prepare } = await loadPaste();
  const ready = prepare(source, fromPage);
  if ('html' in ready) return pasteBlocks(ready.html);
  uploads++;
  toast(ready.images === 1 ? 'Copying 1 image…' : `Copying ${ready.images} images…`, 60_000);
  try {
    const { html, missing } = await ready.done;
    if (closing) return;
    pasteBlocks(html);
    if (missing) toast(`${missing} ${missing === 1 ? 'image' : 'images'} could not be copied, so the link or text was kept`, 6000);
    else toast('Pasted');
  } finally {
    uploads--;
  }
}

function takeFiles(files?: FileList | null, at?: number) {
  const notes = [...(files ?? [])].filter((f) => /\.(md|markdown)$/i.test(f.name));
  if (notes.length) {
    if (at !== undefined) editor.commands.setTextSelection(at);
    Promise.all([loadPaste(), ...notes.map((f) => f.text())]).then(([{ markdownToHtml }, ...t]) => insertHtml(markdownToHtml(t.join('\n\n'))));
    return true;
  }
  const images = [...(files ?? [])].filter((f) => f.type.startsWith('image/'));
  images.forEach((f) => addImage(f, at));
  return images.length > 0;
}

async function upload(file: File) {
  uploads++;
  toast('Uploading image…', 3_600_000);
  try {
    const src = await uploadImage(file);
    toast('Image added');
    return src;
  } catch (err) {
    toast((err as Error).message, 5000);
    return null;
  } finally {
    uploads--;
  }
}

async function addImage(file: File, at?: number) {
  const src = await upload(file);
  if (!src) return;
  const pos = Math.min(at ?? editor.state.selection.to, editor.state.doc.content.size);
  editor.chain().focus().insertContentAt(pos, { type: 'image', attrs: { src, ...sizes.get(src) } }).run();
}

function showCover() {
  const img = $<HTMLImageElement>('#cover');
  $('#cover-open').hidden = $('#cover-remove').hidden = !cover;
  if (cover) img.src = cover;
  $('#cover-button').textContent = cover ? 'Replace cover image' : '+ Add cover image';
}

let forCover = false;
function pick(asCover: boolean) {
  forCover = asCover;
  fileEl.click();
}

fileEl.addEventListener('change', async () => {
  const file = fileEl.files?.[0];
  fileEl.value = '';
  if (!file) return;
  if (!forCover) return addImage(file);
  const src = await upload(file);
  if (!src) return;
  cover = src;
  showCover();
  changed();
});

/* ---- toolbar ---- */

function openLink() {
  linkForm.hidden = !linkForm.hidden;
  if (linkForm.hidden) return;
  linkInput.value = editor.getAttributes('link').href ?? '';
  linkInput.focus();
}

linkForm.addEventListener('submit', (e) => {
  e.preventDefault();
  let href = linkInput.value.trim();
  const chain = editor.chain().focus().extendMarkRange('link');
  if (!href) {
    chain.unsetLink().run();
  } else {
    if (!/^(https?:|mailto:)/i.test(href)) href = `https://${href}`;
    if (!URL.canParse(href)) return toast('That link does not look right');
    if (editor.state.selection.empty && !editor.isActive('link')) {
      chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
    } else chain.setLink({ href }).run();
  }
  linkForm.hidden = true;
});

/* ---- formulas: click one to change its LaTeX ---- */

const mathForm = $<HTMLFormElement>('.math-form');
const mathInput = mathForm.querySelector('textarea')!;
let mathAt = 0;

function openMath(latex: string, pos: number) {
  mathAt = pos;
  linkForm.hidden = true;
  mathForm.hidden = false;
  mathInput.value = latex;
  mathInput.focus();
}

mathForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const latex = mathInput.value.trim();
  const node = editor.state.doc.nodeAt(mathAt);
  if (node?.type.name === 'inlineMath' || node?.type.name === 'blockMath') {
    editor
      .chain()
      .command(({ tr }) => {
        if (latex) tr.setNodeMarkup(mathAt, undefined, { ...node.attrs, latex });
        else tr.delete(mathAt, mathAt + node.nodeSize);
        return true;
      })
      .focus()
      .run();
  }
  mathForm.hidden = true;
});
mathInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    mathForm.requestSubmit();
  }
});

const commands: Record<string, [run: () => unknown, active: () => boolean]> = {
  bold: [() => editor.chain().focus().toggleBold().run(), () => editor.isActive('bold')],
  italic: [() => editor.chain().focus().toggleItalic().run(), () => editor.isActive('italic')],
  h2: [() => editor.chain().focus().toggleHeading({ level: 2 }).run(), () => editor.isActive('heading', { level: 2 })],
  h3: [() => editor.chain().focus().toggleHeading({ level: 3 }).run(), () => editor.isActive('heading', { level: 3 })],
  bullet: [() => editor.chain().focus().toggleBulletList().run(), () => editor.isActive('bulletList')],
  ordered: [() => editor.chain().focus().toggleOrderedList().run(), () => editor.isActive('orderedList')],
  quote: [() => editor.chain().focus().toggleBlockquote().run(), () => editor.isActive('blockquote')],
  justify: [
    () => editor.chain().focus().setTextAlign(editor.isActive({ textAlign: 'justify' }) ? 'left' : 'justify').run(),
    () => editor.isActive({ textAlign: 'justify' }),
  ],
  link: [openLink, () => editor.isActive('link')],
  image: [() => pick(false), () => false],
};

const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-cmd]')];
for (const b of buttons) {
  b.addEventListener('mousedown', (e) => e.preventDefault()); // keep the text selected
  b.addEventListener('click', () => commands[b.dataset.cmd!]![0]());
}
let refreshing = 0;
function requestRefresh() {
  refreshing ||= requestAnimationFrame(() => {
    refreshing = 0;
    for (const b of buttons) b.setAttribute('aria-pressed', String(commands[b.dataset.cmd!]![1]()));
  });
}

/* ---- wiring ---- */

// Keep a title typed while the editor was still loading.
const typedEarly = !recovered && titleEl.value !== start.title;
if (recovered) titleEl.value = start.title;
titleEl.addEventListener('input', changed);
titleEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    editor.commands.focus('start');
  }
});
$('#cover-button').addEventListener('click', () => pick(true));
$('#cover-remove').addEventListener('click', () => {
  cover = null;
  showCover();
  changed();
});
$('#save').addEventListener('click', save);
$('#cancel').addEventListener('click', cancel);
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    save();
  } else if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    if (!linkForm.hidden || !mathForm.hidden) {
      linkForm.hidden = mathForm.hidden = true;
      editor.commands.focus();
    } else cancel();
  }
});

showCover();
statusEl.textContent = recovered ? 'recovered from this browser' : dirty ? 'draft restored' : words();
if (recovered) pushDraft();
if (typedEarly) changed();
(window.requestIdleCallback ?? setTimeout)(loadPaste);
if (document.activeElement === titleEl) {
  // already typing there
} else if (titleEl.value) editor.commands.focus('end');
else titleEl.focus();
