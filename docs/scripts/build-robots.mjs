// Writes docs/public/robots.txt, the file the site serves at /robots.txt: every crawler may read
// every page, the crawlers of the AI products are named group by group from the list in
// docs/.vitepress/crawlers.ts, every group states the Content Signals Policy's signals (every use
// allowed), and the sitemap is named on the real domain.
//
//   node docs/scripts/build-robots.mjs           writes the file
//   node docs/scripts/build-robots.mjs --check   fails when the file on disk is out of date
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(docsDir, 'public/robots.txt');
const { CRAWLERS, CONTENT_SIGNAL } = await import(join(docsDir, '.vitepress/crawlers.ts'));

// The Content Signals Policy (https://contentsignals.org), released by Cloudflare under CC0,
// word for word: the signals below are given under it
const POLICY = `# As a condition of accessing this website, you agree to abide by the
# following content signals:
#
# (a)  If a content-signal = yes, you may collect content for the
#      corresponding use.
# (b)  If a content-signal = no, you may not collect content for the
#      corresponding use.
# (c)  If the website operator does not include a content signal for a
#      corresponding use, the website operator neither grants nor restricts
#      permission via content signal with respect to the corresponding use.
#
# The content signals and their meanings are:
#
# search: building a search index and providing search results (e.g., returning
#         hyperlinks and short excerpts from your website's contents). Search
#         does not include providing AI-generated search summaries.
# ai-input: inputting content into one or more AI models (e.g., retrieval
#           augmented generation, grounding, or other real-time taking of
#           content for generative AI search answers).
# ai-train: training or fine-tuning AI models.
#
# ANY RESTRICTIONS EXPRESSED VIA CONTENT SIGNALS ARE EXPRESS RESERVATIONS OF
# RIGHTS UNDER ARTICLE 4 OF THE EUROPEAN UNION DIRECTIVE 2019/790 ON COPYRIGHT
# AND RELATED RIGHTS IN THE DIGITAL SINGLE MARKET.`;

function group(comment, tokens) {
  return [comment, ...tokens.map((token) => `User-agent: ${token}`), `Content-Signal: ${CONTENT_SIGNAL}`, 'Allow: /'].join('\n');
}

const text = `${[
  '# robots.txt for rocket-state.com, written by docs/scripts/build-robots.mjs',
  '#',
  '# Every page of this site is public documentation, written to be found, read and quoted.',
  '# Search engines and AI products are welcome to crawl all of it, to answer questions with it',
  '# and to learn from it. The crawlers of the AI products are named group by group, each by the',
  "# token its vendor documents, so that no rule written for another crawler can reach them.",
  '#',
  '# The content signals each group states are those of the Content Signals Policy',
  '# (https://contentsignals.org), released by Cloudflare under CC0. Its text follows.',
  '#',
  POLICY,
].join('\n')}

${CRAWLERS.map((vendor) => group(`# ${vendor.vendor}: ${vendor.purpose} (${vendor.documentation})`, vendor.tokens)).join('\n\n')}

${group('# Every other crawler', ['*'])}

Sitemap: https://rocket-state.com/sitemap.xml
`;

if (process.argv.includes('--check')) {
  const current = existsSync(outFile) ? readFileSync(outFile, 'utf8') : '';
  if (current !== text) {
    console.error('docs/public/robots.txt is out of date: run `node docs/scripts/build-robots.mjs`.');
    process.exit(1);
  }
} else {
  writeFileSync(outFile, text);
  console.log(`Wrote ${outFile} (${CRAWLERS.flatMap((vendor) => vendor.tokens).length} crawlers named).`);
}
