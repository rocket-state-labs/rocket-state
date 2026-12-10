import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods, type ReadonlyPod } from '../src';
import { enableMapsAndSets } from '../src/collections/react';
import { Satellite } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

// The switch is global and is never switched off: this file has a module registry of its own
enableMapsAndSets();

function readTexts(container: HTMLElement): Array<string | null> {
  return Array.from(container.querySelectorAll('li')).map((item) => item.textContent);
}

/** Renders `tags$` with one `<li>` per member and counts the renders of each row. */
function renderTags(tags$: ReadonlyPod<Set<string>>) {
  const rowRenders: string[] = [];
  const screen = render(
    <ul>
      <Satellite.Each pod={tags$}>
        {(tag$, tag) => {
          rowRenders.push(tag);
          return <li>{`${tag}:${tag$.get()}`}</li>;
        }}
      </Satellite.Each>
    </ul>,
  );
  rowRenders.length = 0;
  return { ...screen, rowRenders };
}

describe('<Satellite.Each> over a Set', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it('renders one row per member, in the Set’s order, with the member’s pod and the member', () => {
    const tags$ = pod(new Set(['red', 'green']));
    const { container } = renderTags(tags$);

    expect(readTexts(container)).toEqual(['red:red', 'green:green']);
  });

  it('gives a row a read-only pod of its member', () => {
    const tags$ = pod(new Set([{ label: 'red' }]));
    const pods: Array<ReadonlyPod<{ label: string }>> = [];
    render(
      <Satellite.Each pod={tags$}>
        {(tag$) => {
          pods.push(tag$);
          return tag$.label.get();
        }}
      </Satellite.Each>,
    );

    expect(pods[0]?.label.get()).toBe('red');
    expect((pods[0] as unknown as { set?: unknown }).set).toBeUndefined();
    expect((pods[0]?.label as unknown as { set?: unknown }).set).toBeUndefined();
  });

  it('renders only the new row when a member is added', () => {
    const tags$ = pod(new Set(['red', 'green']));
    const screen = renderTags(tags$);

    act(() => tags$.add('blue'));

    expect(readTexts(screen.container)).toEqual(['red:red', 'green:green', 'blue:blue']);
    expect(screen.rowRenders).toEqual(['blue']);
  });

  it('changes nothing when a member that is there is added again', () => {
    const tags$ = pod(new Set(['red', 'green']));
    const screen = renderTags(tags$);

    act(() => tags$.add('red'));

    expect(readTexts(screen.container)).toEqual(['red:red', 'green:green']);
    expect(screen.rowRenders).toEqual([]);
  });

  it('takes a deleted member’s row away and renders no other', () => {
    const tags$ = pod(new Set(['red', 'green', 'blue']));
    const screen = renderTags(tags$);

    act(() => tags$.delete('green'));

    expect(readTexts(screen.container)).toEqual(['red:red', 'blue:blue']);
    expect(screen.rowRenders).toEqual([]);
  });

  it('takes every row away on clear(), and shows the members added after', () => {
    const tags$ = pod(new Set(['red', 'green']));
    const screen = renderTags(tags$);

    act(() => tags$.clear());
    expect(readTexts(screen.container)).toEqual([]);

    act(() => tags$.add('blue'));
    expect(readTexts(screen.container)).toEqual(['blue:blue']);
  });

  it('follows a new Set in another order by moving its rows, which do not render', () => {
    const tags$ = pod(new Set(['red', 'green', 'blue']));
    const screen = renderTags(tags$);
    const itemsBefore = Array.from(screen.container.querySelectorAll('li'));

    act(() => tags$.set(new Set(['blue', 'red', 'green'])));

    expect(readTexts(screen.container)).toEqual(['blue:blue', 'red:red', 'green:green']);
    expect(Array.from(screen.container.querySelectorAll('li'))).toEqual([
      itemsBefore[2],
      itemsBefore[0],
      itemsBefore[1],
    ]);
    expect(screen.rowRenders).toEqual([]);
  });

  it('gives every object member a row of its own', () => {
    const first = { label: 'first' };
    const second = { label: 'second' };
    const members$ = pod(new Set([first, second]));
    const { container } = render(
      <ul>
        <Satellite.Each pod={members$}>
          {(member$, member) => <li>{`${member.label}=${member$.label.get()}`}</li>}
        </Satellite.Each>
      </ul>,
    );

    act(() => members$.delete(first));
    act(() => members$.add({ label: 'third' }));

    expect(readTexts(container)).toEqual(['second=second', 'third=third']);
  });

  it('lists a read-only view of a Set', () => {
    const tags$ = pod(new Set(['red']));
    const screen = renderTags(tags$.readonly());

    act(() => tags$.add('green'));

    expect(readTexts(screen.container)).toEqual(['red:red', 'green:green']);
    expect(screen.rowRenders).toEqual(['green']);
  });
});
