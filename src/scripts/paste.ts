import { Marked } from 'marked';
import { importImage, sizes } from './images';
import { bareFormula, hasMath, latexToMarkdown, looksLikeLatex } from './latex';

// Turns pasted Markdown source, or HTML copied from a page such as GitHub,
// into plain HTML the editor understands. Nothing here is trusted: the editor
// only keeps the nodes it knows, and the server checks the note again on save.

const MARKDOWN = [
  /^#{1,6} .+(?:\n[ \t]*\n|\n*(?![\s\S]))/m, // a heading with a blank line after it, not a code comment
  /^ {0,3}(?:```|~~~)/m,
  /^\s*(?:[-*+]|\d+[.)]) \S/m,
  /^ {0,3}> ?\S/m,
  /^\s*\|?\s*:?-{3,}:?\s*\|/m,
  /\*\*[^\s*][^*\n]*\*\*/,
  /\[[^\]\n]*\]\([^)\s]+[^)\n]*\)/,
];

const looksLikeMarkdown = (t: string) => MARKDOWN.some((re) => re.test(t)) || hasMath(t);

// The first line of a Mermaid diagram, after any settings or comments.
const MERMAID =
  /^(?:\s*---\n[\s\S]*?\n---\n|\s*%%.*\n)*\s*(?:(?:graph|flowchart)(?:[ \t]+(?:TB|TD|BT|RL|LR))?|sequenceDiagram|classDiagram(?:-v2)?|stateDiagram(?:-v2)?|erDiagram|gantt|pie(?:[ \t]+(?:showData|title).*)?|journey|gitGraph.*|mindmap|timeline|quadrantChart|requirementDiagram|kanban|(?:xychart|sankey|block|packet|architecture|radar)(?:-beta)?(?:[ \t]+horizontal)?|C4(?:Context|Container|Component|Dynamic|Deployment))[ \t]*;?\n\s*\S/;

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inlineMath = (tex: string) => `<span data-type="inline-math" data-latex="${escape(tex.trim())}"></span>`;
const blockMath = (tex: string) => `<div data-type="block-math" data-latex="${escape(tex.trim())}"></div>`;

// Formulas are taken out before Markdown can read their _ and * as formatting.
const BLOCK_MATH = /^ {0,3}(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|(\\begin\{((?:equation|align|alignat|gather|multline|eqnarray|displaymath|math)\*?)\}[\s\S]+?\\end\{\4\}))[ \t]*(?:\n+|$)/;
const INLINE_MATH = /^(?:\$\$([^$]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$`([^`\n]+)`\$|\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\w))/;
// KaTeX knows the inner environments but not these two old names.
const known = (tex: string) => tex.replace(/\\(begin|end)\{(?:displaymath|math)\}/g, '').replace(/\{eqnarray(\*?)\}/g, '{align$1}').replace(/\{multline(\*?)\}/g, '{gather$1}').replace(/\\label\{[^}]*\}/g, '');

const marked = new Marked({
  gfm: true,
  extensions: [
    {
      name: 'blockMath',
      level: 'block',
      start: (src) => src.match(/^ {0,3}(?:\$\$|\\\[|\\begin\{)/m)?.index,
      tokenizer(src) {
        const m = BLOCK_MATH.exec(src);
        return m ? { type: 'blockMath', raw: m[0], tex: known(m[1] ?? m[2] ?? m[3]!) } : undefined;
      },
      renderer: (token) => blockMath(token.tex),
    },
    {
      name: 'inlineMath',
      level: 'inline',
      start: (src) => src.match(/\$|\\\(|\\\[/)?.index,
      tokenizer(src) {
        const m = INLINE_MATH.exec(src);
        if (!m) return undefined;
        const display = m[1] ?? m[2];
        return { type: 'inlineMath', raw: m[0], display: !!display, tex: known(display ?? m[3] ?? m[4] ?? m[5]!) };
      },
      renderer: (token) => (token.display ? blockMath(token.tex) : inlineMath(token.tex)),
    },
  ],
});

export const markdownToHtml = (text: string) => marked.parse(text.replace(/^\uFEFF/, ''), { async: false });

/** HTML for text that is Mermaid, LaTeX or Markdown source, or null for ordinary text. */
export async function textToHtml(text: string) {
  const t = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (MERMAID.test(t)) return `<pre><code class="language-mermaid">${escape(t.trim())}</code></pre>`;
  if (looksLikeLatex(t)) return markdownToHtml(latexToMarkdown(t));
  const formula = await bareFormula(t);
  if (formula) return blockMath(known(formula));
  return looksLikeMarkdown(t) ? markdownToHtml(t) : null;
}

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

/** False for code editors and raw text pages, whose HTML only carries colours. */
export const hasStructure = (html: string) =>
  !!parse(html).querySelector('h1,h2,h3,h4,h5,h6,ul,ol,table,blockquote,a[href],img,strong,em,p code,annotation');

const ALERTS: Record<string, string> = { NOTE: 'Note', TIP: 'Tip', IMPORTANT: 'Important', WARNING: 'Warning', CAUTION: 'Caution' };

// Plain Node methods: the Workers types redefine append, before and replaceWith.
function moveInto(to: Node, from: Node) {
  while (from.firstChild) to.appendChild(from.firstChild);
}

function swap(old: Node, ...next: Node[]) {
  for (const n of next) old.parentNode!.insertBefore(n, old);
  old.parentNode!.removeChild(old);
}

function rename(el: Element, tag: string) {
  const next = el.ownerDocument.createElement(tag);
  moveInto(next, el);
  swap(el, next);
  return next;
}

function tidyMath(doc: Document, fromPage: boolean) {
  const all = (sel: string) => [...doc.body.querySelectorAll<HTMLElement>(sel)];
  const put = (el: Node, html: string) => swap(el, ...parse(html).body.childNodes);
  // Formulas already drawn on a page carry their source with them.
  all('.katex-display').forEach((el) => {
    const tex = el.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
    if (tex) put(el, blockMath(tex));
  });
  all('.katex, math').forEach((el) => {
    const tex = el.isConnected && el.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
    if (tex) put(el, el.getAttribute('display') === 'block' ? blockMath(tex) : inlineMath(tex));
  });
  all('pre > code.language-math').forEach((code) => put(code.parentElement!, blockMath(code.textContent!)));
  if (fromPage) {
    // Only clear formulas, so prices such as $5 and $10 stay as they are.
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const texts: Node[] = [];
    while (walker.nextNode()) if (!walker.currentNode.parentElement!.closest('pre,code,a')) texts.push(walker.currentNode);
    for (const node of texts) {
      const raw = escape(node.textContent!);
      const html = raw.replace(/\$\$([^$]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<![\\\w])\$(?!\s)([^$\n]*[\\^_=][^$\n]*)(?<!\s)\$(?!\w)/g,
        // The text is escaped already, which is what the attribute needs.
        (_m, a, b, c, d) => (a ?? b ? `<div data-type="block-math" data-latex="${(a ?? b).trim()}"></div>` : `<span data-type="inline-math" data-latex="${(c ?? d).trim()}"></span>`));
      if (html !== raw) put(node, html);
    }
  }
  // A formula on its own line can leave empty paragraphs around it.
  all('[data-type="block-math"]').forEach((el) => {
    for (const p of [el.previousElementSibling, el.nextElementSibling]) if (p?.tagName === 'P' && !p.childNodes.length) p.remove();
  });
}

function tidy(doc: Document, fromPage: boolean) {
  const all = (sel: string) => [...doc.body.querySelectorAll<HTMLElement>(sel)];
  tidyMath(doc, fromPage);
  all('script,style,svg,button,clipboard-copy,a.anchor,picture > source').forEach((el) => el.remove());

  // Alerts: "> [!NOTE]" in source, a coloured box on GitHub.
  all('.markdown-alert').forEach((el) => rename(el, 'blockquote'));
  all('blockquote > p:first-child').forEach((p) => {
    const first = p.firstChild;
    const m = first?.nodeType === 3 && first.textContent!.match(/^\s*\[!(\w+)\]\s*/);
    if (!m || !ALERTS[m[1]!.toUpperCase()]) return;
    first!.textContent = first!.textContent!.slice(m[0].length);
    const label = doc.createElement('p');
    label.innerHTML = `<strong>${ALERTS[m[1]!.toUpperCase()]}</strong>`;
    p.parentNode!.insertBefore(label, p);
    if (!p.textContent!.trim() && !p.querySelector('img')) p.remove();
  });

  // Checkboxes: a list of only tasks becomes a task list, any other box a symbol.
  const boxOf = (li: Element) => li.querySelector<HTMLInputElement>(':scope > input[type=checkbox], :scope > p:first-child > input[type=checkbox], :scope > label input[type=checkbox]');
  all('ul').forEach((ul) => {
    const items = [...ul.children];
    if (!items.length || !items.every((li) => li.tagName === 'LI' && boxOf(li))) return;
    ul.dataset.type = 'taskList';
    for (const li of items as HTMLElement[]) {
      const box = boxOf(li)!;
      li.dataset.type = 'taskItem';
      li.dataset.checked = String(box.hasAttribute('checked'));
      box.remove();
      // The editor reads a task from its first div, so give it one.
      const inner = doc.createElement('div');
      moveInto(inner, li);
      li.appendChild(inner);
    }
  });
  all('input[type=checkbox]').forEach((box) => swap(box, doc.createTextNode(box.hasAttribute('checked') ? '☑ ' : '☐ ')));

  all('kbd,samp').forEach((el) => rename(el, 'code'));
  all('summary').forEach((el) => {
    const title = doc.createElement('strong');
    moveInto(title, el);
    rename(el, 'p').appendChild(title);
  });
  all('pre').forEach((pre) => {
    const code = pre.querySelector('code') ?? pre;
    code.textContent = code.textContent!.replace(/\n$/, '');
  });

  // Links that only work inside the original repository keep their text.
  all('a').forEach((a) => {
    if (!/^(https?:|mailto:)/i.test(a.getAttribute('href') ?? '')) swap(a, ...a.childNodes);
  });

  // align="center" on a block or table cell becomes the editor's own alignment.
  all('td[align],th[align]').forEach((cell) => {
    if (cell.querySelector('p')) return;
    const p = doc.createElement('p');
    moveInto(p, cell);
    cell.appendChild(p);
  });
  all('[align]').forEach((el) => {
    const align = el.getAttribute('align')!.toLowerCase();
    if (!['center', 'right', 'justify'].includes(align) || el.tagName === 'IMG' || el.tagName === 'TABLE') return;
    // Loose text in a centred div needs a paragraph to carry the alignment.
    if (el.tagName === 'DIV' && !el.querySelector('p,h1,h2,h3,h4,h5,h6,ul,ol,table,pre,div,blockquote')) el = rename(el, 'p');
    for (const b of [el, ...el.querySelectorAll<HTMLElement>('p,h1,h2,h3,h4,h5,h6')]) {
      if (/^(P|H[1-6])$/.test(b.tagName) && !b.style.textAlign) b.style.textAlign = align;
    }
  });
}

/** GitHub's own image pages refuse other sites, its raw host does not. */
const directUrl = (src: string) =>
  src.replace(/^https?:\/\/github\.com\/([^/]+\/[^/]+)\/(?:raw|blob)\//, 'https://raw.githubusercontent.com/$1/');

/** Copies outside images into this app. One that cannot be copied leaves its text or link. */
async function bringImages(doc: Document, images: HTMLImageElement[]) {
  const copies = new Map<string, Promise<string | null>>();
  const queue = [...images];
  let missing = 0;
  const worker = async () => {
    for (let img = queue.shift(); img; img = queue.shift()) {
      const src = img.getAttribute('src') ?? '';
      const alt = img.getAttribute('alt')?.trim() ?? '';
      const outside = /^(https?:|data:image\/)/i.test(src);
      if (outside && !copies.has(src)) copies.set(src, importImage(directUrl(src)));
      let copy: string | null = null;
      let badge = false;
      try {
        copy = outside ? await copies.get(src)! : null;
        badge = outside && copy === null;
      } catch {}
      if (copy) {
        img.setAttribute('src', copy);
        const size = sizes.get(copy);
        if (size) {
          img.setAttribute('width', String(size.width));
          img.setAttribute('height', String(size.height));
        }
        // A heading cannot hold an image, so it goes just above.
        const heading = img.closest('h1,h2,h3,h4,h5,h6');
        heading?.parentNode!.insertBefore(img, heading);
        continue;
      }
      if (!badge) missing++;
      let text: Node = doc.createTextNode(outside ? alt || 'image' : `![${alt}](${src})`);
      if (/^https?:/i.test(src) && !img.closest('a')) {
        const a = doc.createElement('a');
        a.href = src;
        a.appendChild(text);
        text = a;
      }
      swap(img, text, doc.createTextNode(' '));
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return missing;
}

/** Returns at once when there are no images to fetch, so ordinary pastes feel instant. */
export function prepare(html: string, fromPage: boolean): { html: string } | { images: number; done: Promise<{ html: string; missing: number }> } {
  const doc = parse(html);
  tidy(doc, fromPage);
  const images = [...doc.body.querySelectorAll('img')].filter((img) => {
    const src = (img.getAttribute('src') ?? '').replace(location.origin, '');
    if (!/^\/img\/[0-9a-f-]{36}$/.test(src)) return true;
    img.setAttribute('src', src);
    return false;
  });
  const finish = () => {
    doc.body.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((h) => h.textContent!.trim() || h.querySelector('[data-type]') || h.remove());
    return doc.body.innerHTML;
  };
  if (!images.length) return { html: finish() };
  return { images: images.length, done: bringImages(doc, images).then((missing) => ({ html: finish(), missing })) };
}
