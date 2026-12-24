// Checks the tax tips and deadlines against the IRS pages they cite: every `proof` phrase must still appear on its page.
// Needs internet, so it isn't part of `npm test` or CI. Run it by hand: npm run check-tips
// It also lists dollar amounts and percentages in a tip that its page doesn't mention. Worked examples
// ("a $1,000 write-off saves $120") land in that list too, so read it rather than trust it.
import { TAX_DATES, TAX_TIPS, CHECKED_ON } from '../src/logic/taxTips.ts';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const ENTITIES = { amp: '&', nbsp: ' ', quot: '"', apos: "'", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', ndash: '–', mdash: '—' };

/** Text of the page's own content, lowercased, with curly quotes made straight so phrases match. */
function pageText(html) {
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

const DATES = TAX_DATES.map((d) => ({ id: `${d.name} ${d.by}`, url: d.url, proof: d.proof }));
const urls = [...new Set([...TAX_TIPS, ...DATES].map((t) => t.url))];
const pages = new Map();
for (let i = 0; i < urls.length; i += 4) {
  // A few at a time, to go easy on irs.gov.
  const batch = urls.slice(i, i + 4);
  const got = await Promise.all(batch.map(fetchPage));
  batch.forEach((url, j) => pages.set(url, got[j]));
}

const NUMBER = /\$\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?%/g;
const notes = [];
let failed = 0;

for (const [url, page] of pages) {
  if (page.finalUrl && page.finalUrl !== url) notes.push(`moved: ${url} -> ${page.finalUrl}`);
}
for (const tip of [...TAX_TIPS, ...DATES]) {
  const page = pages.get(tip.url);
  if (page.error) {
    failed++;
    console.log(`FAIL ${tip.id}: could not load ${tip.url} (${page.error})`);
    continue;
  }
  const missing = tip.proof.filter((p) => !page.text.includes(p.toLowerCase()));
  if (missing.length) {
    failed++;
    console.log(`FAIL ${tip.id}: page doesn't say ${missing.map((m) => `"${m}"`).join(', ')} (${tip.url})`);
  }
  const unseen = [...new Set(`${tip.title ?? ''} ${tip.body ?? ''}`.match(NUMBER) ?? [])].filter((n) => !page.text.includes(n));
  if (unseen.length) notes.push(`${tip.id}: ${unseen.join(', ')}`);
}

console.log(`\n${TAX_TIPS.length} tips, ${DATES.length} deadlines, ${urls.length} pages, ${failed} failed. The tips say they were checked on ${CHECKED_ON}.`);
console.log(`Deadlines run to ${TAX_DATES.at(-1).by}. After that the daily tip stops following the calendar.`);
if (notes.length) console.log(`\nTo read (numbers a page doesn't mention, or pages that moved):\n  ${notes.join('\n  ')}`);
process.exitCode = failed ? 1 : 0;
