import { day } from '../lib/dates';
import { confirmBox, send, showImage, toast } from './ui';

async function copyLink(slug: string) {
  const link = `${location.origin}/s/${slug}`;
  try {
    await navigator.clipboard.writeText(link);
    toast('Link copied. Anyone with it can read this note');
  } catch {
    toast(link, 10_000);
  }
}

const actions: Record<string, (el: HTMLElement) => Promise<void>> = {
  async star(el) {
    const on = el.getAttribute('aria-pressed') !== 'true';
    await send('PUT', `/api/notes/${el.dataset.id}/star`, { on });
    el.setAttribute('aria-pressed', String(on));
    el.textContent = el.closest('.menu') ? (on ? 'unfavourite' : 'favourite') : on ? '★' : '☆';
  },
  async share(el) {
    const { slug } = await send('PUT', `/api/notes/${el.dataset.id}/share`, { on: true });
    await copyLink(slug);
    const off = document.querySelector<HTMLElement>('[data-action="unshare"]');
    if (off) off.hidden = false;
    el.textContent = 'copy link';
  },
  async unshare(el) {
    await send('PUT', `/api/notes/${el.dataset.id}/share`, { on: false });
    el.hidden = true;
    document.querySelector('[data-action="share"]')!.textContent = 'share';
    toast('Link switched off');
  },
  async delete(el) {
    if (!(await confirmBox('Delete this note? This cannot be undone.', 'Delete'))) return;
    await send('DELETE', `/api/notes/${el.dataset.id}`);
    location.href = '/notes';
  },
  async like(el) {
    const on = el.getAttribute('aria-pressed') !== 'true';
    const { likes } = await send('PUT', `/api/like/${el.dataset.slug}`, { on });
    el.setAttribute('aria-pressed', String(on));
    el.querySelector('[data-count]')!.textContent = likes;
  },
};

document.addEventListener('click', async (e) => {
  const el = (e.target as Element).closest<HTMLButtonElement>('[data-action]');
  if (!el) return;
  el.disabled = true;
  try {
    await actions[el.dataset.action!]?.(el);
  } catch (err) {
    toast((err as Error).message);
  } finally {
    el.disabled = false;
  }
});

// Cover images are shown small; a click opens the original size.
document.addEventListener('click', (e) => {
  const img = (e.target as Element).closest('[data-zoom]')?.querySelector('img');
  if (img) showImage(img.src);
});

// Menus close on a click elsewhere, on Escape, and once something in them is chosen.
document.addEventListener('click', (e) => {
  const t = e.target as Element;
  for (const menu of document.querySelectorAll<HTMLDetailsElement>('.menu[open]')) {
    if (!menu.contains(t) || t.closest('.contents a, [data-action]')) menu.open = false;
  }
});
document.addEventListener('keydown', (e) => {
  const menu = document.querySelector<HTMLDetailsElement>('.menu[open]');
  if (e.key !== 'Escape' || !menu || document.querySelector('dialog')!.open) return;
  menu.open = false;
  menu.querySelector('summary')!.focus();
});

// Only for notes saved before drawings were stored with them.
if (document.querySelector('.article .math:not(:has(.katex, .katex-error)), .article pre:not([hidden]) > code.language-mermaid')) {
  import('./rich').then(({ drawAll }) => drawAll(document)).catch(console.error);
}

for (const pre of document.querySelectorAll<HTMLElement>('.article .prose pre')) {
  const box = document.createElement('div');
  box.className = 'code-box';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy-code';
  button.setAttribute('aria-label', 'Copy code');
  button.textContent = 'copy';
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pre.textContent ?? '');
      toast('Copied');
    } catch {
      toast('Could not copy');
    }
  });
  pre.replaceWith(box);
  box.appendChild(pre);
  box.appendChild(button);
}

document.querySelector('[data-clear]')?.addEventListener('click', async () => {
  if (!(await confirmBox('Delete all your notes? This cannot be undone.', 'Delete all'))) return;
  try {
    await send('DELETE', '/api/notes');
    location.href = '/notes';
  } catch (err) {
    toast((err as Error).message);
  }
});

document.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if (e.key !== 'n' || e.ctrlKey || e.metaKey || e.altKey || t.isContentEditable || t.closest('input, textarea, dialog')) return;
  e.preventDefault();
  location.href = '/new';
});

// The server's clock may be a day apart from the reader's.
document.querySelector('[data-today]')!.textContent = day(Date.now());
document.querySelector('[data-year]')!.textContent = String(new Date().getFullYear());

const saved = sessionStorage.getItem('nc.toast');
if (saved) {
  sessionStorage.removeItem('nc.toast');
  toast(saved);
}
