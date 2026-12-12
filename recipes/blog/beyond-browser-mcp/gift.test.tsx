// @vitest-environment jsdom
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { GiftShop as FixedGiftShop } from './GiftShop.fixed.tsx';
import { GiftShop as BuggyGiftShop } from './GiftShop.tsx';
import { useCart } from './giftStore.ts';

/**
 * The regression test of "Beyond Browser MCP", and what the article says of its session. The test
 * clicks "Save gift note" and checks the message, then the store: on the page with the bug the
 * first check passes and the second fails, the split the two tools showed; on the fixed page both
 * pass. The article's quotes of the session are held against the transcript recorded from it.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const articleFolder = '../../../docs/.vitepress/theme/blog/articles/beyond-browser-mcp';
const article = readHere('../../../docs/blog/beyond-browser-mcp.md');

afterEach(() => {
  useCart.setState({ items: [], giftNote: '' });
});

function buttonNamed(container: Element, name: string): HTMLButtonElement {
  return Array.from(container.querySelectorAll('button')).find(
    (button) => button.textContent === name,
  ) as HTMLButtonElement;
}

/** The test the article shows: render the page, click Save gift note, check the message, then the store. */
async function saveAndCheck(GiftShop: ComponentType): Promise<void> {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(<GiftShop />));
  try {
    // #region check
    await act(async () => buttonNamed(container, 'Save gift note').click());

    assert.equal(container.querySelector('[role="status"]')?.textContent, 'Gift note saved');
    assert.equal(useCart.getState().giftNote, 'Happy launch day!');
    // #endregion check
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
}

/** The fenced blocks of a language in the article, in order. */
function blocksOf(language: string): string[] {
  return [...article.matchAll(new RegExp('```' + language + '\\n([\\s\\S]*?)\\n```', 'g'))].map(
    (match) => match[1],
  );
}

describe('the regression test', () => {
  it('fails on the store and not on the message, on the page with the bug', async () => {
    const failure = await saveAndCheck(BuggyGiftShop).then(
      () => undefined,
      (error: unknown) => error as Error,
    );
    expect(failure?.name).toBe('AssertionError');
    const quoted = blocksOf('text').find((block) => block.includes('AssertionError'));
    const quotedMessage = quoted
      ?.split('\n')
      .slice(1)
      .map((line) => line.replace(/^ {2}/, ''))
      .join('\n')
      .trim();
    expect(failure?.message.trim()).toBe(
      quotedMessage?.replace(/^AssertionError \[ERR_ASSERTION\]: /, ''),
    );
  });

  it('passes on the fixed page', async () => {
    await expect(saveAndCheck(FixedGiftShop)).resolves.toBeUndefined();
  });

  it('differs from the fixed page by the diff the article shows', () => {
    const diff = blocksOf('diff')[0].split('\n');
    const before = diff.filter((line) => !line.startsWith('+')).map((line) => line.slice(1).trim());
    const after = diff.filter((line) => !line.startsWith('-')).map((line) => line.slice(1).trim());
    /** The save handler of a page, and the rest of it, each line trimmed. */
    const partsOf = (file: string) => {
      const lines = readHere(file)
        .split('\n')
        .map((line) => line.trim());
      const start = lines.indexOf('// #region save');
      const end = lines.indexOf('// #endregion save');
      const rest = [...lines.slice(0, start), ...lines.slice(end + 1)].filter(
        (line) => !/^\/\/ The (buggy|fixed) page/.test(line),
      );
      return { save: lines.slice(start + 1, end), rest };
    };
    const bug = partsOf('./GiftShop.tsx');
    const fixed = partsOf('./GiftShop.fixed.tsx');
    expect(bug.save).toEqual(before);
    expect(fixed.save).toEqual(after);
    expect(fixed.rest).toEqual(bug.rest);
  });
});

describe('the session the article quotes', () => {
  const transcript = readHere(`${articleFolder}/recorded/transcript.md`);
  const results = transcript
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as unknown);

  /** Every field of `part` is in `whole`, with the same value. */
  function isPartOf(part: unknown, whole: unknown): boolean {
    if (part === null || typeof part !== 'object') return Object.is(part, whole);
    if (whole === null || typeof whole !== 'object') return false;
    if (Array.isArray(part))
      return (
        Array.isArray(whole) &&
        part.length === whole.length &&
        part.every((item, index) => isPartOf(item, whole[index]))
      );
    return Object.entries(part).every(([key, value]) =>
      isPartOf(value, (whole as Record<string, unknown>)[key]),
    );
  }

  it('is kept as JSON with the same text, for the site and Node to import', () => {
    const encoded = JSON.parse(readHere(`${articleFolder}/recorded/transcript.json`)) as {
      text: string;
    };
    expect(encoded.text).toBe(transcript);
  });

  it('quotes every result as the session returned it', () => {
    const quoted = blocksOf('json').map((block) => JSON.parse(block) as unknown);
    expect(quoted.length).toBeGreaterThan(0);
    for (const block of quoted)
      expect(
        results.some((result) => isPartOf(block, result)),
        JSON.stringify(block),
      ).toBe(true);
  });

  it('quotes the first page reading as the browser tool returned it', () => {
    const page = blocksOf('text')[0];
    expect(transcript).toContain(`\n${page}\n`);
  });
});
