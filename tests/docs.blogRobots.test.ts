import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * `docs/public/robots.txt`, the file the site serves: every crawler may read every page, the AI
 * products' crawlers are each named, the content signals allow every use, and the sitemap is on
 * the real domain. Read as a crawler reads it (RFC 9309): a group is the user agents named
 * together, then their rules.
 */
const text = readFileSync(new URL('../docs/public/robots.txt', import.meta.url), 'utf8');
const lines = text
  .split('\n')
  .map((line) => line.replace(/#.*$/, '').trim())
  .filter((line) => line !== '');

interface Group {
  agents: string[];
  rules: Array<{ field: string; value: string }>;
}

function readGroups(): Group[] {
  const groups: Group[] = [];
  for (const line of lines) {
    const [field, ...rest] = line.split(':');
    const value = rest.join(':').trim();
    const name = field.trim().toLowerCase();
    if (name === 'sitemap') continue;
    const current = groups[groups.length - 1];
    if (name === 'user-agent') {
      if (current === undefined || current.rules.length > 0)
        groups.push({ agents: [value], rules: [] });
      else current.agents.push(value);
    } else if (current !== undefined) {
      current.rules.push({ field: name, value });
    }
  }
  return groups;
}

/** Whether a path may be crawled by an agent, by the longest matching rule (RFC 9309, 2.2.2). */
function isAllowed(agent: string, path: string): boolean {
  const groups = readGroups();
  const group =
    groups.find((candidate) =>
      candidate.agents.some((name) => name.toLowerCase() === agent.toLowerCase()),
    ) ?? groups.find((candidate) => candidate.agents.includes('*'));
  const matching = (group?.rules ?? [])
    .filter(
      (rule) =>
        (rule.field === 'allow' || rule.field === 'disallow') &&
        rule.value !== '' &&
        path.startsWith(rule.value),
    )
    .sort((one, other) => other.value.length - one.value.length);
  return matching[0]?.field !== 'disallow';
}

const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
];

describe("the site's robots.txt", () => {
  it('disallows no page', () => {
    expect(lines.filter((line) => /^disallow:\s*\S/i.test(line))).toEqual([]);
  });

  it('names the sitemap on the real domain', () => {
    expect(lines).toContain('Sitemap: https://rocket-state.com/sitemap.xml');
  });

  it('names the crawlers of the AI products one by one, each allowed everything', () => {
    const named = readGroups().flatMap((group) => group.agents);
    for (const crawler of AI_CRAWLERS) {
      expect(named, crawler).toContain(crawler);
    }
    expect(
      readGroups().every((group) =>
        group.rules.some((rule) => rule.field === 'allow' && rule.value === '/'),
      ),
    ).toBe(true);
  });

  it('states the content signals, allowing search, AI input and AI training, for every crawler', () => {
    for (const group of readGroups()) {
      expect(group.rules).toContainEqual({
        field: 'content-signal',
        value: 'search=yes, ai-input=yes, ai-train=yes',
      });
    }
    expect(readGroups().some((group) => group.agents.includes('*'))).toBe(true);
  });

  it('lets every crawler reach every address of the blog', () => {
    const addresses = [
      '/blog/',
      '/blog/an-article',
      '/blog/an-article.md',
      '/blog/topics/agents',
      '/blog/feed.xml',
      '/blog/feed.json',
      '/blog/share/an-article.png',
      '/llms.txt',
      '/sitemap.xml',
    ];
    for (const agent of [...AI_CRAWLERS, 'Googlebot', 'Bingbot', 'SomeOtherBot']) {
      for (const address of addresses) {
        expect(isAllowed(agent, address), `${agent} ${address}`).toBe(true);
      }
    }
  });
});
