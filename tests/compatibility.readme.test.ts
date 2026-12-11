import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINES } from '../.github/scripts/compatibility/lines.ts';
import {
  ADAPTERS_BLOCK,
  buildAdaptersTable,
  buildReactTable,
  REACT_BLOCK,
  renderReadme,
  replaceBlock,
} from '../.github/scripts/compatibility/readme-blocks.ts';
import {
  addVerifiedReleases,
  formatDate,
  isDate,
  parseVerifiedData,
  serializeVerifiedData,
  VERIFIED_DATA_PATH,
} from '../.github/scripts/compatibility/verified-data.ts';

const README = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const DATA_TEXT = readFileSync(new URL(`../${VERIFIED_DATA_PATH}`, import.meta.url), 'utf8');

const SOME_REACT_RELEASES = {
  '19.3.1': '2026-12-11',
  '16.8.0': '2026-11-22',
  '19.0.0': '2026-11-22',
  '17.0.2': '2026-11-23',
  '16.14.0': '2026-12-10',
  '19.10.0': '2026-12-12',
};

const EMPTY_README = [
  'Before',
  REACT_BLOCK.start,
  REACT_BLOCK.end,
  'Between',
  ADAPTERS_BLOCK.start,
  ADAPTERS_BLOCK.end,
  'After',
  '',
].join('\n');

describe("React's table", () => {
  it('has one row per major, with its range, its count and its newest release', () => {
    expect(buildReactTable(SOME_REACT_RELEASES)).toBe(
      [
        '',
        '',
        '| React | Verified releases | Releases | Newest verified | Verified Date |',
        '| :--- | :--- | ---: | :--- | :--- |',
        '| React 16 | `16.8.0` to `16.14.0` | 2 | `16.14.0` | 2026-12-10 |',
        '| React 17 | `17.0.2` | 1 | `17.0.2` | 2026-11-23 |',
        '| React 19 | `19.0.0` to `19.10.0` | 3 | `19.10.0` | 2026-12-12 |',
        '',
      ].join('\n'),
    );
  });

  it('lists the majors oldest first, whatever order the data has them in', () => {
    const table = buildReactTable({ '19.0.0': '2026-01-02', '16.8.0': '2026-01-01' });
    expect(table.indexOf('React 16')).toBeLessThan(table.indexOf('React 19'));
  });

  it('gains no row for a new release of a major it already has', () => {
    const before = buildReactTable(SOME_REACT_RELEASES);
    const after = buildReactTable({ ...SOME_REACT_RELEASES, '19.10.1': '2026-12-13' });
    expect(after.split('\n')).toHaveLength(before.split('\n').length);
  });
});

describe("The adapters' table", () => {
  it('has one row per library, with its range, its count and its newest release', () => {
    const table = buildAdaptersTable(
      {
        'legend-state-3': {
          '3.0.0-beta.9': '2026-12-01',
          '3.0.0-beta.48': '2026-12-03',
          '3.0.0-beta.10': '2026-12-02',
        },
      },
      LINES,
    );
    expect(table).toContain(
      '| Legend-State 3 (pre-releases) | `@legendapp/state` | `3.0.0-beta.9` to `3.0.0-beta.48` | 3 | `3.0.0-beta.48` | 2026-12-03 |',
    );
    expect(table.trim().split('\n')).toHaveLength(3);
  });

  it('shows a single release without a range', () => {
    expect(buildAdaptersTable({ jotai: { '3.1.0': '2026-12-10' } }, LINES)).toContain(
      '| Jotai | `jotai` | `3.1.0` | 1 | `3.1.0` | 2026-12-10 |',
    );
  });

  it('leaves out a library with nothing verified, and React, which has a table of its own', () => {
    const table = buildAdaptersTable(
      { react: { '19.0.0': '2026-12-10' }, mobx: {}, jotai: { '3.1.0': '2026-12-10' } },
      LINES,
    );
    expect(table).not.toContain('React');
    expect(table).not.toContain('MobX');
  });

  it('is a sentence until a library has a release recorded', () => {
    expect(buildAdaptersTable({}, LINES)).not.toContain('|');
  });
});

describe('renderReadme', () => {
  const data = {
    react: SOME_REACT_RELEASES,
    zustand: { '5.0.0': '2026-12-09', '5.1.0': '2026-12-10' },
  };

  it('rewrites only what is between the markers', () => {
    const rendered = renderReadme(EMPTY_README, data, LINES);
    expect(rendered.startsWith(`Before\n${REACT_BLOCK.start}\n\n| React |`)).toBe(true);
    expect(rendered).toContain(`${REACT_BLOCK.end}\nBetween\n${ADAPTERS_BLOCK.start}\n\n| Library`);
    expect(rendered.endsWith(`${ADAPTERS_BLOCK.end}\nAfter\n`)).toBe(true);
  });

  it('changes nothing when it is run a second time', () => {
    const once = renderReadme(EMPTY_README, data, LINES);
    expect(renderReadme(once, data, LINES)).toBe(once);
  });

  it('throws for a README without the markers, rather than writing nothing', () => {
    expect(() => replaceBlock('# README\n', ADAPTERS_BLOCK, 'table')).toThrow(
      'README.md is missing <!-- ADAPTER_COMPAT_START -->',
    );
  });

  it.each([
    [
      'a start marker twice',
      `${EMPTY_README}${ADAPTERS_BLOCK.start}\n`,
      'ADAPTER_COMPAT_START --> 2 times',
    ],
    [
      'an end marker twice',
      `${EMPTY_README}${ADAPTERS_BLOCK.end}\n`,
      'ADAPTER_COMPAT_END --> 2 times',
    ],
    [
      'a second copy of the whole block',
      `${EMPTY_README}${ADAPTERS_BLOCK.start}\nold table\n${ADAPTERS_BLOCK.end}\n`,
      '2 times',
    ],
    ['the end before the start', `${ADAPTERS_BLOCK.end}\n${ADAPTERS_BLOCK.start}\n`, 'before'],
    ['only one of the two', `${ADAPTERS_BLOCK.start}\n`, 'is missing'],
  ])(
    'throws for a README with %s, rather than rewriting one of them',
    (_description, readme, message) => {
      expect(() => replaceBlock(readme, ADAPTERS_BLOCK, 'table')).toThrow(message);
    },
  );

  it('throws for duplicated markers when it renders the whole README', () => {
    expect(() => renderReadme(`${EMPTY_README}${REACT_BLOCK.start}\n`, data, LINES)).toThrow(
      'REACT_COMPAT_START --> 2 times',
    );
  });

  it('is what README.md holds: the tables are never edited by hand', () => {
    expect(renderReadme(README, parseVerifiedData(DATA_TEXT, LINES), LINES)).toBe(README);
  });
});

describe('compatibility/verified.json', () => {
  it('is written as serializeVerifiedData writes it', () => {
    expect(serializeVerifiedData(parseVerifiedData(DATA_TEXT, LINES), LINES)).toBe(DATA_TEXT);
  });

  it('lists every line, in the order of the configuration, oldest version first', () => {
    const text = serializeVerifiedData(
      { jotai: { '3.1.0': '2026-12-10', '3.0.2': '2026-12-09' } },
      LINES,
    );
    expect(Object.keys(JSON.parse(text))).toEqual(LINES.map((line) => line.id));
    expect(text.indexOf('3.0.2')).toBeLessThan(text.indexOf('3.1.0'));
  });

  it('writes the same bytes for the same data, however it was built', () => {
    const forwards = addVerifiedReleases(
      {},
      [
        { lineId: 'jotai', version: '3.0.2' },
        { lineId: 'jotai', version: '3.1.0' },
      ],
      '2026-12-10',
    );
    const backwards = addVerifiedReleases(
      {},
      [
        { lineId: 'jotai', version: '3.1.0' },
        { lineId: 'jotai', version: '3.0.2' },
      ],
      '2026-12-10',
    );
    expect(serializeVerifiedData(forwards, LINES)).toBe(serializeVerifiedData(backwards, LINES));
  });

  it('keeps the first date of a release recorded twice', () => {
    const data = addVerifiedReleases(
      { jotai: { '3.0.2': '2026-12-01' } },
      [{ lineId: 'jotai', version: '3.0.2' }],
      '2026-12-10',
    );
    expect(data.jotai['3.0.2']).toBe('2026-12-01');
  });

  it('does not change the data it is given', () => {
    const before = { jotai: { '3.0.2': '2026-12-01' } };
    addVerifiedReleases(before, [{ lineId: 'jotai', version: '3.1.0' }], '2026-12-10');
    expect(before).toEqual({ jotai: { '3.0.2': '2026-12-01' } });
  });

  it.each([
    ['a list', '[]'],
    ['a line that does not exist', '{"left-pad": {}}'],
    ['a version that is not one', '{"jotai": {"latest": "2026-12-10"}}'],
    ['a date that is no day', '{"jotai": {"3.0.2": "2026-02-30"}}'],
    ['a line id that every object has', '{"__proto__": {}}'],
  ])('refuses %s', (_description, text) => {
    expect(() => parseVerifiedData(text, LINES)).toThrow();
  });
});

describe('dates', () => {
  it('are days in UTC, YYYY-MM-DD', () => {
    expect(formatDate(new Date('2026-12-10T23:59:59Z'))).toBe('2026-12-10');
    expect(isDate('2026-12-10')).toBe(true);
    expect(isDate('2026-13-01')).toBe(false);
    expect(isDate('10/12/2026')).toBe(false);
  });
});
