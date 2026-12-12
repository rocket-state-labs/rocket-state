import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "How to Give AI Visibility Into MobX, Jotai and Valtio Applications" says of its capture
 * holds: the removal's events in each library, the events each run held, the quiet write that
 * made no event, which libraries carried it into the next event, the fixes, and the reader's
 * script ending by itself. These files are the ones the capture ran.
 */
interface WishlistEvent {
  type: string;
  action?: { type: string; args?: unknown[] };
  changes?: Array<{ path: string; before?: unknown; after?: unknown; removed?: boolean }>;
}

interface Call {
  tool: string;
  result: {
    events?: WishlistEvent[];
    timedOut?: boolean;
    eventsHeld?: number;
    labels?: Array<{ label: string; events: number }>;
    state?: Record<string, unknown>;
  };
}

interface Run {
  app: string;
  screen: string[];
  calls: Call[];
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/mobx-jotai-valtio-ai-visibility/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

const LIBRARIES = ['mobx', 'jotai', 'valtio'];
const waitsOf = (run: Run) =>
  run.calls.filter((call) => call.tool === 'wait_for_event').map((call) => call.result);
const lastStatusOf = (run: Run) =>
  run.calls.filter((call) => call.tool === 'status').at(-1)?.result;
const statesOf = (run: Run) =>
  run.calls.filter((call) => call.tool === 'get_state').map((call) => call.result.state ?? {});
const empty = { __type: 'Set', value: [] };
const ofAntenna = { __type: 'Set', value: ['antenna'] };
const seenOf = (library: string, state: Record<string, unknown>) =>
  library === 'jotai' ? state.Seen : (state.Wishlist as Record<string, unknown>).seen;

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the removal as one MobX event, two Jotai events and one Valtio event', () => {
    const [mobx, jotai, valtio] = LIBRARIES.map(
      (name) => waitsOf(capture.runs[name])[2].events ?? [],
    );
    expect(mobx.map((event) => event.action)).toEqual([{ type: 'remove', args: ['fuel-cell'] }]);
    expect(mobx[0].changes?.[0]).toEqual({
      path: 'Wishlist.items[0]',
      before: 'fuel-cell',
      removed: true,
    });
    expect(jotai.map((event) => [event.type, event.action?.type])).toEqual([
      ['jotai/Wishlist', 'Remove'],
      ['jotai/WishlistCount', 'Remove'],
    ]);
    expect(valtio).toHaveLength(1);
    expect(valtio[0].action).toBeUndefined();
    expect(valtio[0].changes?.map((change) => change.path)).toEqual([
      'Wishlist.items[0]',
      'Wishlist.count',
    ]);
  });

  it('held 5, 11 and 5 events over the whole script', () => {
    expect(LIBRARIES.map((name) => lastStatusOf(capture.runs[name])?.eventsHeld)).toEqual([
      5, 11, 5,
    ]);
  });

  it('shows the quiet write making no event, while every app held it', () => {
    for (const name of LIBRARIES) {
      const run = capture.runs[name];
      expect(waitsOf(run)[3]).toEqual(expect.objectContaining({ events: [], timedOut: true }));
      expect(run.screen.filter((line) => line.startsWith('in the app'))).toEqual([
        'in the app, seen holds ["antenna"]',
        'in the app, seen holds ["antenna"]',
      ]);
      expect(seenOf(name, statesOf(run)[1])).toEqual(empty);
    }
  });

  it('shows MobX and Valtio carrying it into the next event, and Jotai not', () => {
    for (const name of ['mobx', 'valtio']) {
      const next = waitsOf(capture.runs[name])[4].events ?? [];
      expect(next[0].changes).toContainEqual({
        path: 'Wishlist.seen',
        before: empty,
        after: ofAntenna,
      });
      expect(seenOf(name, statesOf(capture.runs[name])[2])).toEqual(ofAntenna);
    }
    const jotai = capture.runs.jotai;
    expect(seenOf('jotai', statesOf(jotai)[2])).toEqual(empty);
    expect(lastStatusOf(jotai)?.labels?.find((label) => label.label === 'Seen')?.events).toBe(1);
  });

  it('shows each fix giving the quiet write its own event, MobX with no action', () => {
    for (const name of LIBRARIES) {
      const [event] = waitsOf(capture.runs[`${name}-fixed`])[3].events ?? [];
      expect(event.changes?.[0]).toEqual(
        expect.objectContaining({ before: empty, after: ofAntenna }),
      );
      if (name === 'mobx') expect(event.action).toBeUndefined();
    }
  });

  it('ran the reader script as its own process for each library, each ending by itself', () => {
    expect(capture.runs.reader.screen).toEqual(
      LIBRARIES.map((name) => `node run.mjs ${name}: 5 steps, exit code 0`),
    );
  });
});

describe('the wishlists of the article', () => {
  it('differ from their fixed versions by the fix alone', () => {
    const fixes: Record<string, string[]> = {
      mobx: ['seen = new Set();', 'seen: observable,'],
      jotai: [
        'export const seenAtom = atom(/** @type {Set<string>} */ (new Set()));',
        'markSeen: (id) => store.set(seenAtom, new Set([...store.get(seenAtom), id])),',
      ],
      valtio: ["import { proxySet } from 'valtio/utils';", 'seen: proxySet(),'],
    };
    for (const name of LIBRARIES) {
      const extension = name === 'valtio' ? 'ts' : 'mjs';
      const bug = readHere(`./wishlist-${name}.${extension}`).split('\n');
      const fixed = readHere(`./wishlist-${name}-fixed.${extension}`).split('\n');
      const onlyFixed = fixed.filter(
        (line) => !bug.includes(line) && !line.startsWith('// wishlist-'),
      );
      expect(onlyFixed.map((line) => line.trim())).toEqual(fixes[name]);
    }
  });
});
