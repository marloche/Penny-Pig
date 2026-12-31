// Reads a web page's own text, for the scripts that check facts against their source.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const ENTITIES = { amp: '&', nbsp: ' ', quot: '"', apos: "'", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', ndash: '–', mdash: '—' };

/** Text of the page's own content, lowercased, with curly quotes made straight so phrases match. */
export function pageText(html) {
  // Only what's inside <main>: the site menus around it would match almost any word.
  const start = html.search(/<main[\s>]/i);
  const end = html.lastIndexOf('</main>');
  return (start >= 0 && end > start ? html.slice(start, end) : html)
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

async function fetchPage(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html' }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { text: pageText(await res.text()), finalUrl: res.url };
    } catch (err) {
      if (attempt === 3) return { error: err.message ?? String(err) };
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

/** Every page once, a few at a time to go easy on the site. */
export async function fetchPages(urls) {
  const pages = new Map();
  for (let i = 0; i < urls.length; i += 4) {
    const batch = urls.slice(i, i + 4);
    const got = await Promise.all(batch.map(fetchPage));
    batch.forEach((url, j) => pages.set(url, got[j]));
  }
  return pages;
}
