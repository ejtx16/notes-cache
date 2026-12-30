// Draws diagrams and formulas in the browser: in the editor, and for notes saved
// before the server did it. The big libraries load only when something needs them.
import katexCss from 'katex/dist/katex.min.css?url';
import { KATEX } from '../lib/math';

let katexReady: Promise<(typeof import('katex'))['default']> | undefined;

export function loadKatex() {
  katexReady ??= import('katex').then((m) => m.default);
  if (!document.querySelector('#katex-css')) {
    const link = Object.assign(document.createElement('link'), { id: 'katex-css', rel: 'stylesheet', href: katexCss });
    document.head.appendChild(link);
  }
  return katexReady;
}

export async function drawFormula(latex: string, into: HTMLElement, block: boolean) {
  const katex = await loadKatex();
  katex.render(latex, into, { ...KATEX, displayMode: block });
}

let count = 0;
let mermaidReady: Promise<(typeof import('mermaid'))['default']> | undefined;

function loadMermaid() {
  mermaidReady ??= import('mermaid').then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, theme: 'neutral',
      // Dagre is small. The default layout engine alone is a 450 KB download.
      layout: 'dagre',
      // Plain SVG text, since the drawing is shown as an image.
      htmlLabels: false, flowchart: { htmlLabels: false }, fontFamily: 'Arial, Helvetica, sans-serif',
    });
    return mermaid;
  });
  return mermaidReady;
}

const drawings = new Map<string, Promise<string>>();

async function toSvg(code: string) {
  const mermaid = await loadMermaid();
  const { svg } = await mermaid.render(`diagram-${++count}`, code);
  const box = document.createElement('template');
  box.innerHTML = svg;
  const el = box.content.querySelector('svg')!;
  const view = el.getAttribute('viewBox')?.split(/[ ,]+/) ?? [];
  // As an image it needs a size of its own, and strict XML.
  if (view.length === 4) {
    el.setAttribute('width', view[2]!);
    el.setAttribute('height', view[3]!);
  }
  el.removeAttribute('style');
  return new XMLSerializer().serializeToString(el);
}

/** The drawing as SVG text, made once per source. Rejects with a short reason when the diagram has a mistake. */
export function diagramSvg(code: string) {
  let svg = drawings.get(code);
  if (!svg) {
    if (drawings.size > 50) drawings.clear();
    drawings.set(code, (svg = toSvg(code)));
  }
  return svg;
}

/** Shown as an image, so nothing inside a diagram can ever run or reach the page. */
export async function diagramImage(code: string) {
  const img = document.createElement('img');
  img.className = 'drawing';
  img.alt = `Diagram: ${code.slice(0, 500)}`;
  img.src = `data:image/svg+xml,${encodeURIComponent(await diagramSvg(code))}`;
  await img.decode();
  return img;
}

export async function drawAll(root: Document) {
  await Promise.all([...root.querySelectorAll<HTMLElement>('.math:not(:has(.katex, .katex-error))')].map((el) => drawFormula(el.textContent ?? '', el, el.tagName === 'DIV')));
  for (const code of root.querySelectorAll<HTMLElement>('pre:not([hidden]) > code.language-mermaid')) {
    const pre = code.parentElement!;
    try {
      const figure = document.createElement('div');
      figure.className = 'diagram';
      figure.appendChild(await diagramImage(code.textContent ?? ''));
      pre.parentNode!.insertBefore(figure, pre);
      pre.hidden = true; // kept for the copy button
    } catch {
      // A diagram with a mistake stays readable as code.
    }
  }
}
