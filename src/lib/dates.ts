export const day = (ms: number) =>
  new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export const pageParam = (url: URL) => {
  const n = Number(url.searchParams.get('page'));
  return Number.isSafeInteger(n) && n > 0 && n < 100_000 ? n : 1;
};
