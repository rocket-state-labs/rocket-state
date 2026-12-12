/**
 * The `_headers` rules that serve the pages' Markdown copies: each copy sent as Markdown, naming
 * its page as canonical. Cloudflare Pages documents a rule's path as an exact path, a path ending
 * in a splat, or whole segments as placeholders; a splat or a placeholder followed by `.md` is not
 * documented, so it is not relied on: every copy gets an exact rule of its own. Pages reads at most
 * 100 rules, so the copies that matter most get them first (the home page, the blog's articles,
 * the first pages of each arm, then the rest in order), and the build says how many have one.
 */
const RULE_LIMIT = 100;
const SITE = 'https://rocket-state.com';

function countRules(text: string): number {
  return text.split('\n').filter((line) => line.startsWith('/')).length;
}

/** The page a copy is the copy of: `/why/index.md` is `/why/`, `/learn/install.md` is `/learn/install`. */
export function pageOfCopy(address: string): string {
  return address.endsWith('/index.md') ? address.slice(0, -'index.md'.length) : address.slice(0, -'.md'.length);
}

/** Copies most worth a rule first: the home page, the blog's articles, shallow pages, then by name. */
export function byImportance(addresses: string[]): string[] {
  const rank = (address: string): number => {
    if (address === '/index.md') return 0;
    if (/^\/blog\/[^/]+\.md$/.test(address) && address !== '/blog/index.md') return 1;
    return 2 + address.split('/').length;
  };
  return [...addresses].sort((one, other) => rank(one) - rank(other) || one.localeCompare(other));
}

export function headerRulesFor(addresses: string[], existing: string): { text: string; covered: number } {
  const budget = RULE_LIMIT - countRules(existing);
  const chosen = byImportance(addresses).slice(0, Math.max(0, budget));
  const rules = chosen.map(
    (address) =>
      `${address}\n  Content-Type: text/markdown; charset=utf-8\n  Link: <${SITE}${pageOfCopy(address)}>; rel="canonical"`,
  );
  const text = `${existing.trimEnd()}\n\n# The pages' Markdown copies (written by docs/scripts/build-page-copies.mjs)\n${rules.join('\n')}\n`;
  return { text, covered: chosen.length };
}
