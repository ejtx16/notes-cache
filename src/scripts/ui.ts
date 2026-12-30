let timer: number | undefined;

export function toast(message: string, ms = 2400) {
  const el = document.querySelector<HTMLElement>('.toast')!;
  el.textContent = message;
  el.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(() => (el.hidden = true), ms);
}

export function confirmBox(question: string, action: string): Promise<boolean> {
  const box = document.querySelector('dialog')!;
  box.querySelector('p')!.textContent = question;
  box.querySelector('.primary')!.textContent = action;
  box.returnValue = 'no';
  box.showModal();
  return new Promise((done) => box.addEventListener('close', () => done(box.returnValue === 'yes'), { once: true }));
}

let viewer: HTMLDialogElement | undefined;

/** Shows an image over the page at its original size. A click or Escape closes it. */
export function showImage(src: string) {
  if (!viewer) {
    viewer = document.createElement('dialog');
    viewer.className = 'viewer';
    viewer.setAttribute('aria-label', 'Image');
    viewer.innerHTML = '<button type="button" aria-label="Close image"><img alt="" /></button>';
    viewer.addEventListener('click', () => viewer!.close());
    document.body.appendChild(viewer); // last, so confirmBox still finds its own dialog first
  }
  viewer.querySelector('img')!.src = src;
  viewer.showModal();
}

export async function send(method: string, url: string, body?: unknown, extra?: Record<string, string>): Promise<any> {
  const raw = body instanceof Blob;
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: raw ? { 'content-type': body.type || 'application/octet-stream', ...extra } : { 'content-type': 'application/json' },
      body: raw ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the server');
  }
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong');
  // Pages the browser got ready before this change are out of date, so drop them.
  document.querySelector('script[type=speculationrules]')?.remove();
  return data;
}
