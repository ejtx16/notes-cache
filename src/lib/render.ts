// Turns the editor's JSON into HTML. Only the nodes, marks and URLs listed here
// can come out, and all text is escaped, so the result is safe to show to readers.

export interface DocNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type?: string; attrs?: Record<string, unknown> }[];
  content?: DocNode[];
}

export interface Rendered {
  html: string;
  text: string;
  words: number;
  firstImage: string | null;
}

/** Finished pieces the caller can supply. Without them the source is kept, and the browser draws it. */
export interface Drawn {
  formula?: (latex: string, block: boolean) => string;
  /** Mermaid source to SVG. Only ever shown as an image, where a browser runs no scripts. */
  diagrams?: Map<string, string>;
}

const IMAGE_SRC = /^\/img\/[0-9a-f-]{36}$/;
const MAX_DEPTH = 40;
const ALIGNS = ['center', 'right', 'justify'];
const SIMPLE_MARKS: Record<string, string> = {
  bold: 'strong', italic: 'em', strike: 's', underline: 'u', code: 'code',
};
const SIMPLE_BLOCKS: Record<string, string> = {
  bulletList: 'ul', listItem: 'li', blockquote: 'blockquote', tableRow: 'tr',
};

export const isImageSrc = (v: unknown): v is string => typeof v === 'string' && IMAGE_SRC.test(v);

export function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function safeLink(href: unknown) {
  if (typeof href !== 'string') return null;
  try {
    const url = new URL(href);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

const pixels = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 && (v as number) <= 10_000 ? (v as number) : 0);

/** An SVG as an image address. Its own size is included so the page never jumps. */
function drawing(svg: string, source: string) {
  const box = svg.match(/^<svg[^>]*\sviewBox="[-\d.]+[ ,]+[-\d.]+[ ,]+([\d.]+)[ ,]+([\d.]+)"/);
  if (!box) return '';
  const size = `width="${Math.ceil(Number(box[1]))}" height="${Math.ceil(Number(box[2]))}"`;
  const url = `data:image/svg+xml,${svg.replace(/[%#"<>&\s]+/g, (c) => (c === ' ' ? c : encodeURIComponent(c)))}`;
  return `<div class="diagram"><img class="drawing" src="${url}" ${size} alt="Diagram: ${escapeHtml(source.slice(0, 500))}" decoding="async"></div>`;
}

export function renderDoc(doc: DocNode, drawn: Drawn = {}): Rendered {
  const text: string[] = [];
  let firstImage: string | null = null;
  let headings = 0;

  const children = (n: DocNode, depth: number): string =>
    Array.isArray(n.content) ? n.content.map((c) => render(c, depth + 1)).join('') : '';

  const align = (n: DocNode) => (ALIGNS.includes(n.attrs?.textAlign as string) ? ` class="${n.attrs!.textAlign}"` : '');
  const span = (n: DocNode, name: string) => {
    const v = Number(n.attrs?.[name]);
    return Number.isInteger(v) && v > 1 && v <= 100 ? ` ${name}="${v}"` : '';
  };

  function render(n: DocNode, depth: number): string {
    if (!n || typeof n !== 'object') return '';
    if (depth > MAX_DEPTH) throw new Error('Note is nested too deeply');

    switch (n.type) {
      case 'text': {
        if (typeof n.text !== 'string') return '';
        text.push(n.text);
        let out = escapeHtml(n.text);
        for (const m of Array.isArray(n.marks) ? n.marks : []) {
          const tag = m?.type && Object.hasOwn(SIMPLE_MARKS, m.type) ? SIMPLE_MARKS[m.type] : null;
          if (tag) out = `<${tag}>${out}</${tag}>`;
          else if (m?.type === 'link') {
            const href = safeLink(m.attrs?.href);
            if (href) out = `<a href="${escapeHtml(href)}" rel="noopener noreferrer nofollow" target="_blank">${out}</a>`;
          }
        }
        return out;
      }
      case 'doc':
        return children(n, depth);
      case 'paragraph': {
        const inner = children(n, depth);
        text.push('\n');
        return `<p${align(n)}>${inner || '<br>'}</p>`;
      }
      case 'heading': {
        const wanted = Number(n.attrs?.level);
        const level = Number.isInteger(wanted) && wanted >= 1 && wanted <= 6 ? wanted : 2;
        const inner = children(n, depth);
        text.push('\n');
        return `<h${level} id="s${++headings}"${align(n)}>${inner}</h${level}>`;
      }
      case 'orderedList': {
        const start = Number(n.attrs?.start);
        return `<ol${Number.isInteger(start) && start > 1 ? ` start="${start}"` : ''}>${children(n, depth)}</ol>`;
      }
      case 'inlineMath':
      case 'blockMath': {
        if (typeof n.attrs?.latex !== 'string') return '';
        const block = n.type === 'blockMath';
        text.push(n.attrs.latex, block ? '\n' : '');
        const tag = block ? 'div' : 'span';
        return `<${tag} class="math">${drawn.formula?.(n.attrs.latex, block) ?? escapeHtml(n.attrs.latex)}</${tag}>`;
      }
      case 'taskList':
        return `<ul class="tasks">${children(n, depth)}</ul>`;
      case 'taskItem':
        return `<li><input type="checkbox" disabled${n.attrs?.checked === true ? ' checked' : ''}><div>${children(n, depth)}</div></li>`;
      case 'table':
        return `<div class="tableWrapper"><table><tbody>${children(n, depth)}</tbody></table></div>`;
      case 'tableHeader':
      case 'tableCell': {
        const tag = n.type === 'tableHeader' ? 'th' : 'td';
        return `<${tag}${span(n, 'colspan')}${span(n, 'rowspan')}>${children(n, depth)}</${tag}>`;
      }
      case 'codeBlock': {
        const inner = children(n, depth);
        text.push('\n');
        const language = typeof n.attrs?.language === 'string' && /^[\w+#.-]{1,30}$/.test(n.attrs.language) ? ` class="language-${n.attrs.language}"` : '';
        const source = n.attrs?.language === 'mermaid' ? (n.content ?? []).map((c) => c?.text ?? '').join('') : '';
        const svg = source && drawn.diagrams?.get(source);
        const picture = svg ? drawing(svg, source) : '';
        return `${picture}<pre${picture ? ' hidden' : ''}><code${language}>${inner}</code></pre>`;
      }
      case 'hardBreak':
        text.push('\n');
        return '<br>';
      case 'horizontalRule':
        return '<hr>';
      case 'image': {
        const src = n.attrs?.src;
        if (!isImageSrc(src)) return '';
        const lazy = firstImage ? ' loading="lazy"' : '';
        firstImage ??= src;
        const w = pixels(n.attrs?.width), h = pixels(n.attrs?.height);
        const size = w && h ? ` width="${w}" height="${h}"` : '';
        const alt = typeof n.attrs?.alt === 'string' ? n.attrs.alt : '';
        return `<img src="${src}" alt="${escapeHtml(alt)}"${size}${lazy} decoding="async">`;
      }
      default: {
        const tag = n.type && Object.hasOwn(SIMPLE_BLOCKS, n.type) ? SIMPLE_BLOCKS[n.type] : null;
        return tag ? `<${tag}>${children(n, depth)}</${tag}>` : '';
      }
    }
  }

  const html = render(doc, 0);
  const plain = text.join('').trim();
  return { html, text: plain, words: plain ? plain.split(/\s+/).length : 0, firstImage };
}

/** Section links for long notes, read back from the HTML made above. */
export function contentsOf(html: string) {
  return [...html.matchAll(/<h([1-3]) id="(s\d+)"[^>]*>(.*?)<\/h\1>/gs)]
    .map((m) => ({ level: Number(m[1]), id: m[2]!, // A drawn formula holds its text twice, so take its LaTeX source instead.
      html: m[3]!.replace(/<span class="katex">[\s\S]*?<annotation[^>]*>([\s\S]*?)<\/annotation>[\s\S]*?<!--\/-->/g, '$1').replace(/<[^>]+>/g, ''),
    }))
    .filter((h) => h.html.trim());
}
