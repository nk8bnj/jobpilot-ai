export function normalizeJobUrl(originalUrl: string): string {
  const url = new URL(originalUrl);
  // Keep hash-based routes and meaningful query parameters such as job IDs.
  if (!url.hash.startsWith('#/') && !url.hash.startsWith('#!')) {
    url.hash = '';
  }
  for (const key of new Set(url.searchParams.keys())) {
    if (/^(utm_.*|gclid|fbclid)$/i.test(key)) {
      url.searchParams.delete(key);
    }
  }
  url.searchParams.sort();
  return url.href;
}
