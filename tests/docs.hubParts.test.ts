import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  describeChange,
  describeEventInWords,
  inlineValue,
  originOf,
  splitType,
} from '../docs/.vitepress/theme/hub/eventText';
import { countReleases, linesOf, sizeLimitOf } from '../docs/.vitepress/theme/hub/libraryFacts';
import {
  createReplayCues,
  type ReplayStage,
} from '../docs/.vitepress/theme/hub/replay/replayScript';
import { LIBRARIES } from '../docs/.vitepress/theme/libraries/libraries';

/**
 * The parts every library's pages are built from write an event the same way everywhere, and
 * read their figures from the repository: these say how, so that ten libraries' pages agree.
 */

describe("the hub's text of an event", () => {
  it('writes a value on one line, as code writes it', () => {
    expect(inlineValue({ type: 'cart/added', payload: { id: 7, 'two words': [1, 'a'] } })).toBe(
      '{ type: "cart/added", payload: { id: 7, "two words": [1, "a"] } }',
    );
  });

  it('cuts a long value, and says so', () => {
    const text = inlineValue({ items: Array.from({ length: 50 }, (_, index) => index) }, 20);
    expect(text).toHaveLength(20);
    expect(text.endsWith('…')).toBe(true);
  });

  it('writes a side of a change that is absent as nothing, and keeps what the server marks', () => {
    expect(describeChange({ path: 'Todos[0]', after: { id: 3 }, inserted: true })).toEqual({
      path: 'Todos[0]',
      before: undefined,
      after: '{ id: 3 }',
      mark: 'inserted',
    });
    expect(describeChange({ path: 'Shop.total', before: 0, after: 40 })).toMatchObject({
      before: '0',
      after: '40',
      mark: undefined,
    });
  });

  it("reads an event's origin where it has one, as a name", () => {
    expect(originOf({ origin: 'persist' })).toBe('persist');
    expect(originOf({})).toBeUndefined();
    expect(originOf({ origin: { not: 'a name' } })).toBeUndefined();
  });

  it('says an event in a sentence: its type, its origin, its action and its error', () => {
    expect(describeEventInWords({ type: 'zustand/Cart', origin: 'persist', changes: [] })).toBe(
      'zustand/Cart, origin persist',
    );
    expect(
      describeEventInWords({
        type: 'useReducer/Cart',
        origin: 'AddButton',
        action: { type: 'added' },
      }),
    ).toBe('useReducer/Cart, origin AddButton, added');
    expect(
      describeEventInWords({
        type: 'redux/Shop',
        action: { type: 'cart/added' },
        error: 'TypeError: x',
      }),
    ).toBe('redux/Shop, cart/added, TypeError: x');
  });

  it('splits a type into its source and its label, which may hold a slash of its own', () => {
    expect(splitType('tanstackQuery/Queries ["a/b"]')).toEqual({
      source: 'tanstackQuery',
      label: 'Queries ["a/b"]',
    });
  });
});

describe("the figures of a library's pages", () => {
  it('counts the releases of the lines it names, from the compatibility record', () => {
    const record = JSON.parse(readFileSync('compatibility/verified.json', 'utf8')) as Record<
      string,
      Record<string, string>
    >;
    const expected = Object.keys(record.redux).length + Object.keys(record['redux-toolkit']).length;
    expect(countReleases(linesOf('redux, redux-toolkit'))).toBe(expected);
  });

  it('refuses a line the record does not follow', () => {
    expect(() => linesOf('redux,reduxx')).toThrow('No compatibility line is called "reduxx"');
  });

  it("reads each library's entry point's size limit, and the switch's", () => {
    for (const library of LIBRARIES.filter((candidate) => candidate.id !== 'rocket')) {
      expect(sizeLimitOf(library.entry)).toMatch(/^\d+(\.\d+)? kB$/);
    }
    expect(sizeLimitOf('rocket-state/adapters')).toMatch(/^\d+(\.\d+)? kB$/);
    expect(() => sizeLimitOf('rocket-state/adapters/nothing')).toThrow();
  });
});

describe('a replay of an agent at work', () => {
  function recordingStage(calls: string[]): ReplayStage {
    const note = (name: string) => () => {
      calls.push(name);
    };
    return {
      setPrompt: note('setPrompt'),
      sendPrompt: note('sendPrompt'),
      startTool: note('startTool'),
      finishTool: note('finishTool'),
      showResult: note('showResult'),
      say: note('say'),
      report: note('report'),
      holdEvent: note('holdEvent'),
      reload: note('reload'),
      finishTurn: note('finishTurn'),
    };
  }

  it('plays its steps in order, each after the one before, and ends the turn last', () => {
    const { cues, duration } = createReplayCues([
      { kind: 'prompt', text: 'Why?' },
      { kind: 'tool', server: 'rocket-state', call: 'status', say: ['One store.'] },
      { kind: 'report', value: '1', action: 'cart/added' },
      { kind: 'tool', server: 'rocket-state', call: 'wait_for_event', rows: [] },
    ]);
    const calls: string[] = [];
    const stage = recordingStage(calls);
    cues.forEach((cue) => cue.run(stage));

    expect(calls.filter((call) => call !== 'setPrompt')).toEqual([
      'sendPrompt',
      'startTool',
      'finishTool',
      'say',
      'report',
      'startTool',
      'holdEvent',
      'finishTool',
      'showResult',
      'finishTurn',
    ]);
    expect(cues.every((cue, index) => index === 0 || cue.at >= cues[index - 1].at)).toBe(true);
    expect(duration).toBeGreaterThan(cues[cues.length - 1].at);
  });
});
