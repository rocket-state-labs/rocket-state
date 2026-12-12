/**
 * Who writes the blog. An article names its author by id (`author: rocket-state-team`). The team
 * signs as an organization; a person is one more entry with `kind: 'person'`, a role, a short bio
 * and links, and is drawn with their portrait (a square image under `docs/public/blog/authors/`)
 * or, without one, with their initials. The same entry is the article's byline, the author block
 * at its end, the feeds' author and the `author` of its structured data.
 */
export interface BlogAuthor {
  /** What an article's `author` names: lowercase words and hyphens. */
  id: string;
  name: string;
  kind: 'organization' | 'person';
  /** What the person does, as a byline shows it ("Maintainer"). */
  role?: string;
  /** One or two sentences, in the third person. */
  bio: string;
  /** Profiles of the author's own, the first of them the one their name links to. */
  links: Array<{ label: string; url: string }>;
  /** A square picture served by the site (`/blog/authors/<id>.png`), at least 192 pixels wide. */
  portrait?: string;
}

export const AUTHORS: BlogAuthor[] = [
  {
    id: 'rocket-state-team',
    name: 'The Rocket State team',
    kind: 'organization',
    bio: 'The people who build Rocket State: the MCP server that shows a coding agent the state of a running app, and the reactive engine built around it.',
    links: [{ label: 'GitHub', url: 'https://github.com/rocket-state-labs/rocket-state' }],
  },
];

export function authorOf(id: string): BlogAuthor | undefined {
  return AUTHORS.find((author) => author.id === id);
}

/** "AB" for "Ada Byron": what a person without a portrait is drawn with. */
export function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter((word) => /^\p{Letter}/u.test(word));
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase();
}
