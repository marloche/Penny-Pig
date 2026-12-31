// Checks the credit card rules against the issuers' own pages: every phrase in `proof` must still be there.
// Needs internet, so it isn't part of `npm test` or CI. Run it every three months: npm run check-cards
import { CARD_FACTS, CARDS_CHECKED_ON } from '../src/logic/cardFacts.ts';
import { fetchPages } from './pages.mjs';

const checks = Object.values(CARD_FACTS).flatMap((c) => c.proof.map((p) => ({ card: c.name, ...p })));
const pages = await fetchPages([...new Set(checks.map((c) => c.url))]);
let failed = 0;
let phrases = 0;
for (const { card, url, says } of checks) {
  const page = pages.get(url);
  if (page.error) {
    failed++;
    console.log(`FAIL ${card}: could not load ${url} (${page.error})`);
    continue;
  }
  phrases += says.length;
  for (const s of says.filter((x) => !page.text.includes(x.toLowerCase()))) {
    failed++;
    console.log(`FAIL ${card}: page doesn't say "${s}" (${url})`);
  }
}
console.log(`\n${phrases} facts on ${pages.size} pages, ${failed} failed. The app says they were checked on ${CARDS_CHECKED_ON}.`);
if (!failed) console.log('All good. Set CARDS_CHECKED_ON in src/logic/cardFacts.ts to today.');
process.exitCode = failed ? 1 : 0;
