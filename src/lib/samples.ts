const p = (...t: string[]) => t.map((x) => `<p>${x}</p>`).join('');
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const h = (t: string) => `<h2>${t}</h2>`;
const tex = (latex: string, block = false) => (block ? `<div class="math">${escape(latex)}</div>` : `<span class="math">${escape(latex)}</span>`);
const diagram = (source: string) => `<pre><code class="language-mermaid">${escape(source)}</code></pre>`;
const tryIt = (source: string) => h('Try it') + p('Copy this and paste it into a new note.') + `<pre><code>${escape(source)}</code></pre>`;
/** Numbers the headings, which the contents list needs. */
const page = (...parts: string[]) => {
  let n = 0;
  return parts.join('').replace(/<h2>/g, () => `<h2 id="s${++n}">`);
};

const MARKDOWN = [
  '## Weekend hike', '', 'Meet at **8 am** by the *north* gate.', '', '- [x] Pack the tent', '- [ ] Check the weather', '',
  '| Trail | Distance |', '| --- | --- |', '| Lake loop | 4 km |', '| Ridge path | 11 km |',
].join('\n');
const LATEX = 'The area is $A = \\pi r^2$.\n\n$$\nx = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\n$$';
const FLOW = 'flowchart LR\n  A[Write a note] --> B{Share it?}\n  B -->|Yes| C[Copy the link]\n  B -->|No| D[Keep it private]';

export const samples: { id: string; title: string; excerpt: string; html: string; bannerGuide?: boolean }[] = [
  {
    id: 'welcome',
    title: 'Welcome to Notes Cache',
    excerpt: 'A minimalist notepad that is fast and can be shared.',
    bannerGuide: true,
    html: p(
      'A minimalist notepad that is fast and can be shared.',
      'Open a card to read it, star it to keep it in Favourites, or share it to get a link anyone can open.',
      'Notes can be as short as a shopping list or as long as an article. Long ones get a reading time and a contents list.',
    ),
  },
  {
    id: 'shortcuts',
    title: 'Keyboard shortcuts',
    excerpt: 'n for a new note, ctrl+s to save, esc to cancel.',
    html: '<ul><li><p><strong>n</strong> new note</p></li><li><p><strong>ctrl+s</strong> save, in the editor</p></li><li><p><strong>esc</strong> cancel, in the editor</p></li></ul>',
  },
  {
    id: 'markdown',
    title: 'Markdown',
    excerpt: 'Paste Markdown and it becomes headings, lists, tables and code.',
    html: page(
      p('Paste Markdown into a note and it turns into formatted text. You can also drop in an <code>.md</code> file.'),
      h('Text'),
      p('Write in <strong>bold</strong>, <em>italic</em>, <s>struck out</s> or <code>code</code>, and add a <a href="https://commonmark.org/help/" rel="noopener noreferrer" target="_blank">link</a>.'),
      '<blockquote><p>A quote stands apart from the rest.</p></blockquote>',
      h('Tasks'),
      '<ul class="tasks"><li><input type="checkbox" disabled checked><div><p>Pack the tent</p></div></li><li><input type="checkbox" disabled><div><p>Check the weather</p></div></li></ul>',
      h('Table'),
      '<div class="tableWrapper"><table><tbody><tr><th><p>Trail</p></th><th><p>Distance</p></th></tr><tr><td><p>Lake loop</p></td><td><p>4 km</p></td></tr><tr><td><p>Ridge path</p></td><td><p>11 km</p></td></tr></tbody></table></div>',
      tryIt(MARKDOWN),
    ),
  },
  {
    id: 'latex',
    title: 'LaTeX',
    excerpt: 'Formulas in a sentence or on a line of their own.',
    html: page(
      p('Paste LaTeX into a note and the formulas are drawn for you. Click a formula in the editor to change it.'),
      h('In a sentence'),
      p('A right triangle follows ' + tex('a^2 + b^2 = c^2') + ', and a circle has the area ' + tex('A = \\pi r^2') + '.'),
      h('On its own line'),
      tex('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', true),
      tex('\\int_{-\\infty}^{\\infty} e^{-x^2} \\, dx = \\sqrt{\\pi}', true),
      h('Matrix'),
      tex('\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix} \\begin{pmatrix} x \\\\ y \\end{pmatrix} = \\begin{pmatrix} 5 \\\\ 6 \\end{pmatrix}', true),
      tryIt(LATEX),
    ),
  },
  {
    id: 'mermaid',
    title: 'Mermaid',
    excerpt: 'Diagrams drawn from a few lines of text.',
    html: page(
      p('Paste Mermaid text into a note and it becomes a diagram.'),
      h('Flowchart'),
      diagram(FLOW),
      h('Sequence'),
      diagram('sequenceDiagram\n  You->>Notes Cache: Share a note\n  Notes Cache-->>You: Secret link\n  You->>Friend: Send the link\n  Friend->>Notes Cache: Open and like it'),
      tryIt(FLOW),
    ),
  },
  {
    id: 'groceries',
    title: 'Groceries (sample)',
    excerpt: 'Oat milk, sourdough, espresso beans, lemons',
    html: '<ul><li><p>Oat milk</p></li><li><p>Sourdough</p></li><li><p>Espresso beans</p></li><li><p>Lemons</p></li></ul>',
  },
];
