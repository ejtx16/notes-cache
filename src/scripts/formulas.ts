import { InputRule, Node, type Editor } from '@tiptap/core';
import type { Node as DocNode } from '@tiptap/pm/model';
import { drawFormula } from './rich';

// The editor's two kinds of formula. The maths library loads with the first one.

type Open = (latex: string, pos: number) => void;

function view(block: boolean, open: Open) {
  return ({ node, getPos }: { node: DocNode; getPos: () => number | undefined; editor: Editor }) => {
    const dom = document.createElement(block ? 'div' : 'span');
    dom.className = 'formula';
    dom.dataset.type = block ? 'block-math' : 'inline-math';
    dom.dataset.latex = node.attrs.latex;
    dom.textContent = node.attrs.latex; // readable until drawn
    drawFormula(node.attrs.latex, dom, block).catch(() => {});
    dom.addEventListener('click', (e) => {
      e.preventDefault();
      const pos = getPos();
      if (pos !== undefined) open(node.attrs.latex, pos);
    });
    return { dom, ignoreMutation: () => true };
  };
}

function formula(block: boolean, open: Open) {
  const tag = block ? 'div' : 'span';
  const type = block ? 'block-math' : 'inline-math';
  return Node.create({
    name: block ? 'blockMath' : 'inlineMath',
    group: block ? 'block' : 'inline',
    inline: !block,
    atom: true,
    addAttributes: () => ({
      latex: { default: '', parseHTML: (el) => el.getAttribute('data-latex'), renderHTML: (a) => ({ 'data-latex': a.latex }) },
    }),
    parseHTML: () => [{ tag: `${tag}[data-type="${type}"]` }],
    renderHTML: ({ HTMLAttributes }) => [tag, { ...HTMLAttributes, 'data-type': type }],
    // Typing $$x$$ makes a formula in the line, and $$$x$$$ one on a line of its own.
    addInputRules() {
      return [
        new InputRule({
          find: block ? /^\$\$\$([^$]+)\$\$\$$/ : /(?<!\$)\$\$([^$\n]+)\$\$$/,
          handler: ({ state, range, match }) => void state.tr.replaceRangeWith(range.from, range.to, this.type.create({ latex: match[1] })),
        }),
      ];
    },
    addNodeView: () => view(block, open),
  });
}

export const formulas = (open: Open) => [formula(false, open), formula(true, open)];
