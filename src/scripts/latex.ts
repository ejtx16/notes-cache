import { loadKatex } from './rich';

// Reads LaTeX that was pasted as plain text. Formulas are left for KaTeX; the
// common text commands of a LaTeX document are rewritten as Markdown.

const MATH_ENV = '(?:equation|align|alignat|gather|multline|eqnarray|displaymath|math)\\*?';
const MATH =
  /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?!\s)(?:\\.|[^$\\\n])+?(?<!\s)\$(?!\w)/;
const MATH_BLOCK = new RegExp(`\\\\begin\\{(${MATH_ENV})\\}[\\s\\S]+?\\\\end\\{\\1\\}`);

const withoutCode = (t: string) => t.replace(/^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1/gm, '').replace(/`[^`\n]*`/g, '');

/** A formula with no $ around it, such as \frac{a}{b} = c. */
export async function bareFormula(text: string) {
  const t = text.trim();
  if (!t || /\n\s*\n/.test(t) || t.length > 2000 || !/\\[a-zA-Z]+/.test(t) || MATH.test(t)) return null;
  const words = t.replace(/\\(?:text|mathrm|operatorname)\{[^}]*\}|\\[a-zA-Z]+/g, ' ');
  if (/[a-z]{3,}\s+[a-z]{3,}/i.test(words)) return null;
  try {
    const katex = await loadKatex();
    katex.renderToString(t, { displayMode: true, throwOnError: true, strict: 'ignore' });
    return t;
  } catch {
    return null;
  }
}

export function looksLikeLatex(text: string) {
  const t = withoutCode(text);
  if (/\\documentclass|\\begin\{(?:document|itemize|enumerate|description|tabular|quote|quotation|verbatim|abstract)\}|\\(?:sub)*section\*?\{/.test(t)) return true;
  if (/^#{1,6} /m.test(t)) return false; // Markdown that only mentions a command
  const prose = t.replace(new RegExp(MATH, 'g'), '').replace(new RegExp(MATH_BLOCK, 'g'), '');
  return /\\(?:textbf|textit|emph|texttt|underline|href)\{/.test(prose);
}

export const hasMath = (text: string) => {
  const t = withoutCode(text);
  return MATH_BLOCK.test(t) || /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\(.+?\\\)|(?<![\\\w])\$(?!\s)[^$\n]*[\\^_=][^$\n]*(?<!\s)\$(?!\w)/.test(t);
};

function list(kind: string, body: string) {
  const items = body.split(/\\item\b/).slice(1);
  return `\n\n${items
    .map((item, i) => {
      const label = item.match(/^\s*\[([^\]]*)\]/);
      const words = (label ? `**${label[1]}** ${item.slice(label[0].length)}` : item).trim();
      const mark = kind === 'enumerate' ? `${i + 1}. ` : '- ';
      return mark + words.replace(/\n(?=[^\n])/g, `\n${' '.repeat(mark.length)}`);
    })
    .join('\n')}\n\n`;
}

function table(body: string) {
  const rows = body
    .replace(/\\(?:hline|toprule|midrule|bottomrule)|\\cline\{[^}]*\}/g, '')
    .split(/\\\\(?:\[[^\]]*\])?/)
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => r.split(/(?<!\\)&/).map((c) => c.trim().replace(/\s+/g, ' ').replace(/\|/g, '\\|')));
  if (!rows.length) return '';
  const width = Math.max(...rows.map((r) => r.length));
  const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ')} |`;
  return `\n\n${[line(rows[0]!), `|${' --- |'.repeat(width)}`, ...rows.slice(1).map(line)].join('\n')}\n\n`;
}

export function latexToMarkdown(source: string) {
  let s = source.replace(/\r\n?/g, '\n');
  const kept: string[] = [];
  const keep = (t: string) => `\uE000${kept.push(t) - 1}\uE001`;

  // Code and formulas first, so nothing below touches them.
  s = s.replace(/\\begin\{(verbatim|lstlisting|minted)\}(?:\[[^\]]*\])?(?:\{[^}]*\})?\n?([\s\S]*?)\\end\{\1\}/g, (_m, _e, code: string) => `\n\n${keep(`\`\`\`\n${code.replace(/\n$/, '')}\n\`\`\``)}\n\n`);
  s = s.replace(/\\verb\*?([^\sa-zA-Z])(.*?)\1/g, (_m, _d, code: string) => keep(`\`${code}\``));
  s = s.replace(/(?<!\\)%.*\n?/g, '');
  const title = s.match(/\\title\{((?:[^{}]|\{[^{}]*\})*)\}/)?.[1];
  const inner = s.match(/\\begin\{document\}([\s\S]*?)(?:\\end\{document\}|$)/);
  if (inner) s = `${title ? `# ${title}\n\n` : ''}${inner[1]}`;
  s = s.replace(new RegExp(MATH_BLOCK, 'g'), (m) => `\n\n${keep(m)}\n\n`);
  s = s.replace(new RegExp(MATH, 'g'), (m) => (/^(?:\$\$|\\\[)/.test(m) ? `\n\n${keep(m)}\n\n` : keep(m)));

  s = s.replace(/\\(?:maketitle|tableofcontents|noindent|centering|newpage|clearpage|bigskip|medskip|smallskip|par|hfill)\b[ \t]*/g, '');
  s = s.replace(/\\(?:usepackage|documentclass|pagestyle|bibliographystyle|bibliography|label|vspace\*?|hspace\*?|title|author|date)(?:\[[^\]]*\])?\{(?:[^{}]|\{[^{}]*\})*\}/g, '');

  // Innermost lists first, so nested ones arrive already written.
  const oneList = /\\begin\{(itemize|enumerate|description)\}(?:\[[^\]]*\])?((?:(?!\\begin\{(?:itemize|enumerate|description)\})[\s\S])*?)\\end\{\1\}/;
  for (let i = 0; i < 200 && oneList.test(s); i++) s = s.replace(oneList, (_m, kind: string, body: string) => list(kind, body.replace(/^[ \t]+(?=\\item)/gm, '')));
  s = s.replace(/\\begin\{tabular\*?\}(?:\[[^\]]*\])?\{(?:[^{}]|\{[^{}]*\})*\}([\s\S]*?)\\end\{tabular\*?\}/g, (_m, body: string) => table(body));
  s = s.replace(/\\begin\{(?:quote|quotation|abstract)\}([\s\S]*?)\\end\{(?:quote|quotation|abstract)\}/g, (_m, body: string) => `\n\n${body.trim().replace(/^[ \t]*/gm, '> ')}\n\n`);
  s = s.replace(/\\(?:begin|end)\{(?:center|figure|table|flushleft|flushright|minipage)\*?\}(?:\[[^\]]*\])?/g, '\n');
  s = s.replace(/\\includegraphics(?:\[[^\]]*\])?\{([^}]*)\}/g, (_m, path: string) => `![](${path})`);

  // Commands from the inside out, so \textbf{\emph{x}} works.
  const wrap: Record<string, (t: string) => string> = {
    textbf: (t) => `**${t}**`, textit: (t) => `*${t}*`, emph: (t) => `*${t}*`, texttt: (t) => `\`${t}\``,
    underline: (t) => `<u>${t}</u>`, url: (t) => `<${t}>`, footnote: (t) => ` (${t})`, caption: (t) => `\n\n*${t}*\n\n`,
    part: (t) => `\n\n# ${t}\n\n`, chapter: (t) => `\n\n# ${t}\n\n`, section: (t) => `\n\n## ${t}\n\n`,
    subsection: (t) => `\n\n### ${t}\n\n`, subsubsection: (t) => `\n\n#### ${t}\n\n`, paragraph: (t) => `\n\n**${t}** `,
    cite: (t) => `[${t}]`, ref: (t) => `[${t}]`, eqref: (t) => `(${t})`, textsc: (t) => t, textrm: (t) => t, mbox: (t) => t, text: (t) => t,
  };
  const command = new RegExp(`\\\\(${Object.keys(wrap).join('|')})\\*?(?:\\[[^\\]]*\\])?\\{([^{}]*)\\}`);
  for (let i = 0; i < 5000; i++) {
    const before = s;
    s = s.replace(/\\href\{([^{}]*)\}\{([^{}]*)\}/, (_m, url: string, t: string) => `[${t}](${url})`);
    s = s.replace(command, (_m, name: string, t: string) => wrap[name]!(t.trim()));
    if (s === before) break;
  }

  s = s.replace(/\\\\(?:\[[^\]]*\])?[ \t]*\n?|\\newline\b[ \t]*\n?/g, '  \n');
  s = s.replace(/\\(?:ldots|dots)\b(?:\{\})?/g, '…').replace(/\\LaTeX\b(?:\{\})?/g, 'LaTeX').replace(/\\TeX\b(?:\{\})?/g, 'TeX');
  s = s.replace(/\\([%&])/g, '$1').replace(/\\([{}])/g, '$1').replace(/``|''/g, (q) => (q === "''" ? '”' : '“'));
  s = s.replace(/(?<![-|\s])---(?![-|])/g, '—').replace(/(?<=\w)--(?=\w)/g, '–').replace(/(?<!~)~(?!~)/g, '\u00A0');
  s = s.replace(/\n{3,}/g, '\n\n');
  return s.replace(/\uE000(\d+)\uE001/g, (_m, i: string) => kept[Number(i)]!).trim();
}
