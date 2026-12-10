import React, { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, afterEach } from 'vitest';
import { launchPods, pod, restorePods, type Pod } from '../src';
import { Satellite, usePodValue } from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

interface Message {
  id: number;
  text: string;
}

/** A fresh list for every test, so no test can see another test's state. */
function createMessages(): Message[] {
  return [
    { id: 1, text: 'Launch sequence initiated' },
    { id: 2, text: 'Main engine start' },
    { id: 3, text: 'Liftoff' },
  ];
}

function readListItems(container: HTMLElement): HTMLLIElement[] {
  return Array.from(container.querySelectorAll('li'));
}

function readListTexts(container: HTMLElement): Array<string | null> {
  return readListItems(container).map((item) => item.textContent);
}

const keyOf = (message: Message) => message.id;

/**
 * How a `<Satellite.Each>` row hears about changes. A row has no subscription of
 * its own: its list is attached to the item, and the row is asked whether it read
 * what changed. Only what a row reads outside its item is subscribed to separately.
 */
describe('<Satellite.Each> rows', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  describe('a row that reads only its own item', () => {
    it('renders once for a change it read, and not at all for one it did not read', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => {
              rowRenderCounts[message$.id.peek()] += 1;
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() => messages$[1].text.set('Engines nominal'));
      act(() => messages$[2].id.set(3));

      expect(readListTexts(container)[1]).toBe('Engines nominal');
      expect(rowRenderCounts).toEqual({ 1: 1, 2: 2, 3: 1 });
    });

    it('renders once when several of the pods it read change in one launch', () => {
      let rowRenderCount = 0;
      const crew$ = pod([{ id: 1, first: 'Sally', last: 'Ride' }]);
      const { container } = render(
        <ul>
          <Satellite.Each pod={crew$} keyExtractor={(member) => member.id}>
            {(member$) => {
              rowRenderCount += 1;
              return (
                <li>
                  {member$.first.get()} {member$.last.get()}
                </li>
              );
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          crew$[0].first.set('Mae');
          crew$[0].last.set('Jemison');
        });
      });

      expect(readListTexts(container)).toEqual(['Mae Jemison']);
      expect(rowRenderCount).toBe(2);
    });

    it('renders once when two separate writes land before React renders', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => {
              rowRenderCounts[message$.id.peek()] += 1;
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        messages$[0].text.set('Hold');
        messages$[2].text.set('Resume');
        messages$[0].text.set('Go');
      });

      expect(readListTexts(container)).toEqual(['Go', 'Main engine start', 'Resume']);
      expect(rowRenderCounts).toEqual({ 1: 2, 2: 1, 3: 2 });
    });

    it('attaches nothing to the pods inside an item', () => {
      const messages$ = pod(createMessages());
      render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      expect(countSubscribers(messages$[0].text)).toBe(0);
      expect(countSubscribers(messages$[0])).toBe(1);
      expect(countSubscribers(messages$)).toBe(1);
    });

    it('lets go of every item when the list unmounts', () => {
      const messages$ = pod(createMessages());
      const { unmount } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      unmount();

      expect(countSubscribers(messages$)).toBe(0);
      expect(countSubscribers(messages$[0])).toBe(0);
      expect(countSubscribers(messages$[2])).toBe(0);
    });

    it('lets go of an item that leaves the list, even while the app still holds its pod', () => {
      const messages$ = pod(createMessages());
      const removed$ = messages$[1];
      render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      expect(countSubscribers(removed$)).toBe(1);

      act(() => {
        messages$.remove((message) => message.id === 2);
      });

      expect(countSubscribers(removed$)).toBe(0);
    });

    it('keeps two lists of the same pod apart: unmounting one leaves the other updating', () => {
      const messages$ = pod(createMessages());
      function Feed() {
        return (
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {(message$) => <li>{message$.text.get()}</li>}
            </Satellite.Each>
          </ul>
        );
      }
      function TwoFeeds({ showsSecond }: { showsSecond: boolean }) {
        return (
          <div>
            <Feed />
            {showsSecond ? <Feed /> : null}
          </div>
        );
      }
      const { container, rerender } = render(<TwoFeeds showsSecond={true} />);
      act(() => messages$[0].text.set('Countdown'));
      expect(readListTexts(container).filter((text) => text === 'Countdown')).toHaveLength(2);

      rerender(<TwoFeeds showsSecond={false} />);
      act(() => messages$[0].text.set('Ignition'));

      expect(readListTexts(container)).toEqual(['Ignition', 'Main engine start', 'Liftoff']);
      expect(countSubscribers(messages$[0])).toBe(1);
    });

    it('follows the list when the component is given another pod', () => {
      const first$ = pod(createMessages());
      const second$ = pod([{ id: 7, text: 'Orbit' }]);
      function Feed({ messages$ }: { messages$: Pod<Message[]> }) {
        return (
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {(message$) => <li>{message$.text.get()}</li>}
            </Satellite.Each>
          </ul>
        );
      }
      const { container, rerender } = render(<Feed messages$={first$} />);

      rerender(<Feed messages$={second$} />);
      act(() => second$[0].text.set('Stable orbit'));
      act(() => first$[0].text.set('Ignored'));

      expect(readListTexts(container)).toEqual(['Stable orbit']);
      expect(countSubscribers(first$)).toBe(0);
      expect(countSubscribers(first$[0])).toBe(0);
    });
    it('lets go cleanly when a list that never had an item unmounts', () => {
      const messages$ = pod<Message[]>([]);
      const { container, unmount } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      expect(readListItems(container)).toHaveLength(0);

      unmount();

      expect(countSubscribers(messages$)).toBe(0);
    });

    it('does not render a row that was told to render and then removed before React got to it', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => {
              rowRenderCounts[message$.id.peek()] += 1;
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        // Two separate launches: the row is in line to render when its item is removed
        messages$[1].text.set('Scrubbed');
        messages$.remove((message) => message.id === 2);
      });

      expect(readListTexts(container)).toEqual(['Launch sequence initiated', 'Liftoff']);
      expect(rowRenderCounts).toEqual({ 1: 1, 2: 1, 3: 1 });
    });

    it('renders no row, and asks for no key, when its parent renders again with the same functions', () => {
      const counts = { rows: 0, keys: 0 };
      const messages$ = pod(createMessages());
      const countedKeyOf = (message: Message) => {
        counts.keys += 1;
        return message.id;
      };
      const renderCountedRow = (message$: Pod<Message>) => {
        counts.rows += 1;
        return <li>{message$.text.get()}</li>;
      };
      let renderParentAgain: () => void = () => undefined;
      function Parent() {
        renderParentAgain = React.useReducer((count: number) => count + 1, 0)[1];
        return (
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={countedKeyOf}>
              {renderCountedRow}
            </Satellite.Each>
          </ul>
        );
      }
      const { container } = render(<Parent />);
      const rowsBefore = readListItems(container);
      expect(counts).toEqual({ rows: 3, keys: 3 });

      act(() => renderParentAgain());

      expect(counts).toEqual({ rows: 3, keys: 3 });
      expect(readListItems(container)).toEqual(rowsBefore);
    });

    it('forgets a row that was in line when the list was emptied, and keeps working afterwards', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
      const messages$ = pod(createMessages());
      let renderParentAgain: () => void = () => undefined;
      function Parent() {
        renderParentAgain = React.useReducer((count: number) => count + 1, 0)[1];
        return (
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {renderCountedRow}
            </Satellite.Each>
          </ul>
        );
      }
      function renderCountedRow(message$: Pod<Message>) {
        rowRenderCounts[message$.id.peek()] += 1;
        return <li>{message$.text.get()}</li>;
      }
      const { container } = render(<Parent />);

      act(() => {
        // Two separate launches: the row is in line to render when the list is emptied
        messages$[1].text.set('Scrubbed');
        messages$.set([]);
      });
      expect(readListTexts(container)).toEqual([]);
      // The parent renders the (empty) list while that row is still in line
      act(() => renderParentAgain());
      expect(readListTexts(container)).toEqual([]);

      act(() => messages$.set([{ id: 4, text: 'Orbit' }]));
      act(() => messages$[0].text.set('Stable orbit'));

      expect(readListTexts(container)).toEqual(['Stable orbit']);
      expect(rowRenderCounts).toEqual({ 1: 1, 2: 1, 3: 1, 4: 2 });
    });

    it('renders a row once when it is told to render and its item is then replaced', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => {
              rowRenderCounts[message$.id.peek()] += 1;
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      const elementAtFirst = readListItems(container)[1];

      act(() => {
        messages$[1].text.set('Hold');
        messages$[1].set({ id: 2, text: 'Resume' });
      });

      expect(readListTexts(container)[1]).toBe('Resume');
      expect(readListItems(container)[1]).toBe(elementAtFirst);
      expect(rowRenderCounts).toEqual({ 1: 1, 2: 2, 3: 1 });
    });

    it('renders the keyed elements of a row that returns an array, and updates them in place', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => [
              <li key="id">{message$.id.get()}</li>,
              <li key="text">{message$.text.get()}</li>,
            ]}
          </Satellite.Each>
        </ul>,
      );
      const textElement = readListItems(container)[1];

      act(() => messages$[0].text.set('Go'));

      expect(readListTexts(container).slice(0, 2)).toEqual(['1', 'Go']);
      expect(readListItems(container)[1]).toBe(textElement);
    });
  });

  describe('rows that stay when one write adds and removes others around them', () => {
    /** Renders `messages$` and counts how often each row rendered, by the id of its item. */
    function renderCounted(messages$: Pod<Message[]>, hasKeyExtractor: boolean) {
      const renderCounts = new Map<number, number>();
      const view = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={hasKeyExtractor ? keyOf : undefined}>
            {(message$) => {
              const id = message$.id.get();
              renderCounts.set(id, (renderCounts.get(id) ?? 0) + 1);
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      return { ...view, renderCounts };
    }
    const rendersOf = (renderCounts: Map<number, number>, ids: number[]) =>
      ids.map((id) => renderCounts.get(id));

    it.each([
      ['with a key function', true],
      ['without a key function', false],
    ])(
      'renders no row again for an insertion and an append made in one write (%s)',
      (_, hasKey) => {
        const [first, second, third] = createMessages();
        const messages$ = pod([first, second, third]);
        const { container, renderCounts } = renderCounted(messages$, hasKey);
        const elementsBefore = readListItems(container);

        act(() =>
          messages$.set([first, { id: 4, text: 'Hold' }, second, third, { id: 5, text: 'Orbit' }]),
        );

        expect(readListTexts(container)).toEqual([
          'Launch sequence initiated',
          'Hold',
          'Main engine start',
          'Liftoff',
          'Orbit',
        ]);
        expect(rendersOf(renderCounts, [1, 2, 3, 4, 5])).toEqual([1, 1, 1, 1, 1]);
        const elements = readListItems(container);
        expect([elements[0], elements[2], elements[3]]).toEqual(elementsBefore);
      },
    );

    it.each([
      ['with a key function', true],
      ['without a key function', false],
    ])('renders no row again for two insertions in different places (%s)', (_, hasKey) => {
      const [first, second, third] = createMessages();
      const messages$ = pod([first, second, third]);
      const { container, renderCounts } = renderCounted(messages$, hasKey);

      act(() =>
        messages$.set([
          { id: 4, text: 'Hold' },
          first,
          { id: 5, text: 'Check' },
          second,
          { id: 6, text: 'Go' },
          third,
        ]),
      );

      expect(readListTexts(container)).toEqual([
        'Hold',
        'Launch sequence initiated',
        'Check',
        'Main engine start',
        'Go',
        'Liftoff',
      ]);
      expect(rendersOf(renderCounts, [1, 2, 3])).toEqual([1, 1, 1]);
    });

    it.each([
      ['with a key function', true],
      ['without a key function', false],
    ])('renders no row again when one row leaves and two arrive in one write (%s)', (_, hasKey) => {
      const [first, second, third] = createMessages();
      const messages$ = pod([first, second, third]);
      const { container, renderCounts } = renderCounted(messages$, hasKey);

      act(() => messages$.set([{ id: 4, text: 'Hold' }, second, { id: 5, text: 'Check' }, third]));

      expect(readListTexts(container)).toEqual(['Hold', 'Main engine start', 'Check', 'Liftoff']);
      expect(rendersOf(renderCounts, [2, 3])).toEqual([1, 1]);
    });

    it('renders no row again when a launch removes one row and appends two', () => {
      const messages$ = pod(createMessages());
      const { container, renderCounts } = renderCounted(messages$, true);

      act(() => {
        launchPods(() => {
          messages$.remove((message) => message.id === 1);
          messages$.push({ id: 4, text: 'Hold' }, { id: 5, text: 'Orbit' });
        });
      });

      expect(readListTexts(container)).toEqual(['Main engine start', 'Liftoff', 'Hold', 'Orbit']);
      expect(rendersOf(renderCounts, [2, 3])).toEqual([1, 1]);
    });

    it('still renders a moved row again when its render function is given the index', () => {
      const [first, second, third] = createMessages();
      const messages$ = pod([first, second, third]);
      const renderCounts = new Map<number, number>();
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$, index) => {
              const id = message$.id.get();
              renderCounts.set(id, (renderCounts.get(id) ?? 0) + 1);
              return (
                <li>
                  {index}: {message$.text.get()}
                </li>
              );
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() =>
        messages$.set([first, { id: 4, text: 'Hold' }, second, third, { id: 5, text: 'Orbit' }]),
      );

      expect(readListTexts(container)).toEqual([
        '0: Launch sequence initiated',
        '1: Hold',
        '2: Main engine start',
        '3: Liftoff',
        '4: Orbit',
      ]);
      expect(rendersOf(renderCounts, [1, 2, 3])).toEqual([1, 2, 2]);
    });
  });

  describe('a row that reads a pod outside its item', () => {
    it('renders again when that pod changes, and only the rows that read it', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      const selectedId$ = pod(1);
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => {
              const id = message$.id.peek();
              rowRenderCounts[id] += 1;
              // Row 3 never looks at the selection
              const isSelected = id !== 3 && selectedId$.get() === id;
              return <li className={isSelected ? 'selected' : ''}>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() => selectedId$.set(2));

      expect(readListItems(container).map((item) => item.className)).toEqual(['', 'selected', '']);
      expect(rowRenderCounts).toEqual({ 1: 2, 2: 2, 3: 1 });
    });

    it('still renders again for changes inside its own item', () => {
      const suffix$ = pod('!');
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => (
              <li>
                {message$.text.get()}
                {suffix$.get()}
              </li>
            )}
          </Satellite.Each>
        </ul>,
      );

      act(() => messages$[2].text.set('Orbit'));
      act(() => suffix$.set('?'));

      expect(readListTexts(container)).toEqual([
        'Launch sequence initiated?',
        'Main engine start?',
        'Orbit?',
      ]);
    });

    it('renders once when its item and the outside pod change in one launch', () => {
      let rowRenderCount = 0;
      const suffix$ = pod('!');
      const messages$ = pod([{ id: 1, text: 'Liftoff' }]);
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => {
              rowRenderCount += 1;
              return (
                <li>
                  {message$.text.get()}
                  {suffix$.get()}
                </li>
              );
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          messages$[0].text.set('Orbit');
          suffix$.set('?');
        });
      });

      expect(readListTexts(container)).toEqual(['Orbit?']);
      expect(rowRenderCount).toBe(2);
    });

    it('subscribes to the outside pod once per row, and releases it on unmount', () => {
      const suffix$ = pod('!');
      const messages$ = pod(createMessages());
      const { unmount } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => (
              <li>
                {message$.text.get()}
                {suffix$.get()}
              </li>
            )}
          </Satellite.Each>
        </ul>,
      );
      expect(countSubscribers(suffix$)).toBe(3);

      unmount();

      expect(countSubscribers(suffix$)).toBe(0);
    });

    it('releases the outside pod for a row whose item is removed', () => {
      const suffix$ = pod('!');
      const messages$ = pod(createMessages());
      render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => (
              <li>
                {message$.text.get()}
                {suffix$.get()}
              </li>
            )}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        messages$.remove((message) => message.id === 1);
      });

      expect(countSubscribers(suffix$)).toBe(2);
    });

    it('never renders a row again for an outside change made together with its removal', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      const suffix$ = pod('!');
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => {
              rowRenderCounts[message$.id.peek()] += 1;
              return (
                <li>
                  {message$.text.get()}
                  {suffix$.get()}
                </li>
              );
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          suffix$.set('?');
          messages$.set([]);
        });
      });

      expect(readListItems(container)).toHaveLength(0);
      expect(rowRenderCounts).toEqual({ 1: 1, 2: 1, 3: 1 });
    });

    it('starts and stops listening as the row starts and stops reading the pod, keeping its element', () => {
      const suffix$ = pod('!');
      const messages$ = pod([{ id: 1, text: 'Liftoff', usesSuffix: false }]);
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
            {(message$) => (
              <li>
                {message$.text.get()}
                {message$.usesSuffix.get() ? suffix$.get() : ''}
              </li>
            )}
          </Satellite.Each>
        </ul>,
      );
      const elementAtFirst = readListItems(container)[0];
      expect(countSubscribers(suffix$)).toBe(0);

      act(() => messages$[0].usesSuffix.set(true));
      expect(countSubscribers(suffix$)).toBe(1);
      act(() => suffix$.set('?'));
      expect(readListTexts(container)).toEqual(['Liftoff?']);

      act(() => messages$[0].usesSuffix.set(false));
      expect(countSubscribers(suffix$)).toBe(0);
      act(() => suffix$.set('#'));

      expect(readListTexts(container)).toEqual(['Liftoff']);
      expect(readListItems(container)[0]).toBe(elementAtFirst);
    });

    it('keeps the elements of a row that returns several, when it starts reading an outside pod', () => {
      const suffix$ = pod('!');
      const messages$ = pod([{ id: 1, text: 'Liftoff', usesSuffix: false }]);
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
            {(message$) => (
              <>
                <li>{message$.text.get()}</li>
                <li>{message$.usesSuffix.get() ? suffix$.get() : 'none'}</li>
              </>
            )}
          </Satellite.Each>
        </ul>,
      );
      const [firstElement, secondElement] = readListItems(container);

      act(() => messages$[0].usesSuffix.set(true));
      act(() => suffix$.set('?'));

      expect(readListTexts(container)).toEqual(['Liftoff', '?']);
      expect(readListItems(container)[0]).toBe(firstElement);
      expect(readListItems(container)[1]).toBe(secondElement);
    });

    it('follows a computed pod, and keeps it computing only while the row is on screen', () => {
      const count$ = pod(2);
      const doubled$ = pod(() => count$.get() * 2);
      const messages$ = pod([{ id: 1, text: 'Burns' }]);
      const { container, unmount } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => (
              <li>
                {message$.text.get()}: {doubled$.get()}
              </li>
            )}
          </Satellite.Each>
        </ul>,
      );
      expect(countSubscribers(count$)).toBe(1);

      act(() => count$.set(5));
      expect(readListTexts(container)).toEqual(['Burns: 10']);

      unmount();
      expect(countSubscribers(doubled$)).toBe(0);
      expect(countSubscribers(count$)).toBe(0);
    });

    it('follows another item of the same list', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => (
              <li>
                {message$.text.get()} (first: {messages$[0].text.get()})
              </li>
            )}
          </Satellite.Each>
        </ul>,
      );

      act(() => messages$[0].text.set('Go'));

      expect(readListTexts(container)).toEqual([
        'Go (first: Go)',
        'Main engine start (first: Go)',
        'Liftoff (first: Go)',
      ]);
    });

    it('follows the length of its own list', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => (
              <li>
                {message$.id.get()} of {messages$.length.get()}
              </li>
            )}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        messages$.push({ id: 4, text: 'Orbit' });
      });

      expect(readListTexts(container)).toEqual(['1 of 4', '2 of 4', '3 of 4', '4 of 4']);
    });

    it('keeps listening inside <StrictMode>, and releases everything on unmount', () => {
      const suffix$ = pod('!');
      const messages$ = pod(createMessages());
      const { container, unmount } = render(
        <StrictMode>
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {(message$) => (
                <li>
                  {message$.text.get()}
                  {suffix$.get()}
                </li>
              )}
            </Satellite.Each>
          </ul>
        </StrictMode>,
      );

      act(() => suffix$.set('?'));
      act(() => messages$[1].text.set('Throttle up'));
      expect(readListTexts(container)[1]).toBe('Throttle up?');

      unmount();

      expect(countSubscribers(suffix$)).toBe(0);
      expect(countSubscribers(messages$)).toBe(0);
      expect(countSubscribers(messages$[1])).toBe(0);
    });
  });

  describe('changes made at awkward moments', () => {
    it('shows a change a later sibling makes to an item while the first render is under way', () => {
      const messages$ = pod(createMessages());
      function LateWriter() {
        // Not something to do in an app; it is the simplest way to change a pod after
        // the rows have rendered and before they are committed
        if (messages$[0].text.peek() !== 'Changed during render') {
          messages$[0].text.set('Changed during render');
        }
        return null;
      }

      const { container } = render(
        <div>
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {(message$) => <li>{message$.text.get()}</li>}
            </Satellite.Each>
          </ul>
          <LateWriter />
        </div>,
      );

      expect(readListTexts(container)[0]).toBe('Changed during render');
    });

    it('shows a change made to an item in a layout effect, before the list has subscribed', () => {
      const messages$ = pod(createMessages());
      function LayoutWriter() {
        React.useLayoutEffect(() => {
          messages$[1].text.set('Changed in a layout effect');
        }, []);
        return null;
      }

      const { container } = render(
        <div>
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {(message$) => <li>{message$.text.get()}</li>}
            </Satellite.Each>
          </ul>
          <LayoutWriter />
        </div>,
      );

      expect(readListTexts(container)[1]).toBe('Changed in a layout effect');
    });

    it('shows a change made to an outside pod in a layout effect, before the row has subscribed', () => {
      const suffix$ = pod('!');
      const messages$ = pod([{ id: 1, text: 'Liftoff' }]);
      function LayoutWriter() {
        React.useLayoutEffect(() => {
          suffix$.set('?');
        }, []);
        return null;
      }

      const { container } = render(
        <div>
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {(message$) => (
                <li>
                  {message$.text.get()}
                  {suffix$.get()}
                </li>
              )}
            </Satellite.Each>
          </ul>
          <LayoutWriter />
        </div>,
      );

      expect(readListTexts(container)).toEqual(['Liftoff?']);
    });

    it('shows a change a later sibling makes to an outside pod while the first render is under way', () => {
      const suffix$ = pod('!');
      const messages$ = pod([{ id: 1, text: 'Liftoff' }]);
      function LateWriter() {
        if (suffix$.peek() !== '?') {
          suffix$.set('?');
        }
        return null;
      }

      const { container } = render(
        <div>
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {(message$) => (
                <li>
                  {message$.text.get()}
                  {suffix$.get()}
                </li>
              )}
            </Satellite.Each>
          </ul>
          <LateWriter />
        </div>,
      );

      expect(readListTexts(container)).toEqual(['Liftoff?']);
    });

    it('renders a row once for an outside change that is followed, in the same commit, by a new item', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0 };
      const suffix$ = pod('!');
      const messages$ = pod([{ id: 1, text: 'Liftoff' }]);
      function LayoutWriter() {
        const suffix = usePodValue(suffix$);
        React.useLayoutEffect(() => {
          // Runs in the commit in which the row was put in line for the new suffix
          if (suffix === '?' && messages$.peek().length === 1) {
            messages$.push({ id: 2, text: 'Orbit' });
          }
        });
        return null;
      }
      const { container } = render(
        <div>
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {(message$) => {
                rowRenderCounts[message$.id.peek()] += 1;
                return (
                  <li>
                    {message$.text.get()}
                    {suffix$.get()}
                  </li>
                );
              }}
            </Satellite.Each>
          </ul>
          <LayoutWriter />
        </div>,
      );

      act(() => suffix$.set('?'));

      expect(readListTexts(container)).toEqual(['Liftoff?', 'Orbit?']);
      expect(rowRenderCounts).toEqual({ 1: 2, 2: 1 });
    });

    it('shows an item change made while rows are being added in the same launch', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => {
              rowRenderCounts[message$.id.peek()] += 1;
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          messages$[0].text.set('Go');
          messages$.push({ id: 4, text: 'Orbit' });
        });
      });

      expect(readListTexts(container)).toEqual(['Go', 'Main engine start', 'Liftoff', 'Orbit']);
      expect(rowRenderCounts).toEqual({ 1: 2, 2: 1, 3: 1, 4: 1 });
    });

    it.runIf(typeof React.startTransition === 'function')(
      'updates a row at once, together with every other reader, for a write made in a transition',
      () => {
        const messages$ = pod(createMessages());
        function FirstText() {
          return <h2>{usePodValue(messages$[0].text)}</h2>;
        }
        const { container } = render(
          <div>
            <FirstText />
            <ul>
              <Satellite.Each pod={messages$} keyExtractor={keyOf}>
                {(message$) => <li>{message$.text.get()}</li>}
              </Satellite.Each>
            </ul>
          </div>,
        );

        act(() => {
          React.startTransition(() => {
            messages$[0].text.set('Go');
          });
          // Before the transition could have rendered anything: both readers already agree
          expect(messages$[0].text.peek()).toBe('Go');
        });

        expect(container.querySelector('h2')?.textContent).toBe('Go');
        expect(readListTexts(container)[0]).toBe('Go');
      },
    );
  });

  describe('a list rendered while a launch is still writing', () => {
    it('never changes an item its key function was given, whatever the launch writes next', () => {
      const messages$ = pod(createMessages());
      const itemsSeen: Array<{ item: Message; copyWhenSeen: Message }> = [];
      let renderWithNewKeyFunction: () => void = () => {};
      function Messages() {
        const [, setRenderCount] = React.useState(0);
        renderWithNewKeyFunction = () => setRenderCount((count) => count + 1);
        // A new function on every render, so the list asks for its keys again
        const rememberAndKey = (message: Message) => {
          itemsSeen.push({ item: message, copyWhenSeen: { ...message } });
          return message.id;
        };
        return (
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={rememberAndKey}>
              {(message$: Pod<Message>) => <li>{message$.text.get()}</li>}
            </Satellite.Each>
          </ul>
        );
      }
      const { container } = render(<Messages />);

      act(() => {
        launchPods(() => {
          messages$[0].text.set('Hold');
          flushSync(renderWithNewKeyFunction);
          messages$[0].text.set('Resume');
          messages$[2].text.set('Orbit');
        });
      });

      for (const { item, copyWhenSeen } of itemsSeen) {
        expect(item).toEqual(copyWhenSeen);
      }
      expect(itemsSeen.map(({ item }) => item.text)).toContain('Hold');
      expect(readListTexts(container)).toEqual(['Resume', 'Main engine start', 'Orbit']);
    });
  });

  describe('a render function that uses hooks', () => {
    function CountingRow(message$: Pod<Message>) {
      'use no memo'; // Reads a pod, which React cannot see: it must run on every render
      const [clicks, setClicks] = React.useState(0);
      return (
        <li onClick={() => setClicks(clicks + 1)}>
          {message$.text.get()} ({clicks})
        </li>
      );
    }

    it('is not rendered a second time for a change it already showed when it rendered for its own state', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      const rowClickSetters: Record<number, (clicks: number) => void> = {};
      const messages$ = pod(createMessages());
      let writeDuringNextRender: () => void = () => undefined;
      function EarlyWriter() {
        const [isWriting, setIsWriting] = React.useState(false);
        writeDuringNextRender = () => setIsWriting(true);
        // Not something to do in an app; it changes the item after its row got in
        // line and before that row renders for a state change of its own
        if (isWriting && messages$[1].text.peek() !== 'Throttle up') {
          messages$[1].text.set('Throttle up');
        }
        return null;
      }
      function StatefulRow(message$: Pod<Message>) {
        'use no memo';
        const [clicks, setClicks] = React.useState(0);
        const id = message$.id.peek();
        rowRenderCounts[id] += 1;
        rowClickSetters[id] = setClicks;
        return (
          <li>
            {message$.text.get()} ({clicks})
          </li>
        );
      }
      const { container } = render(
        <div>
          <EarlyWriter />
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {StatefulRow}
            </Satellite.Each>
          </ul>
        </div>,
      );

      act(() => {
        writeDuringNextRender();
        rowClickSetters[2](1);
      });

      expect(readListTexts(container)).toEqual([
        'Launch sequence initiated (0)',
        'Throttle up (1)',
        'Liftoff (0)',
      ]);
      expect(rowRenderCounts).toEqual({ 1: 1, 2: 2, 3: 1 });

      // The row still follows its item afterwards
      act(() => messages$[1].text.set('Main engine cutoff'));
      expect(readListTexts(container)[1]).toBe('Main engine cutoff (1)');
      expect(rowRenderCounts).toEqual({ 1: 1, 2: 3, 3: 1 });
    });

    it('keeps its state, renders again when the state changes, and still follows its item', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {CountingRow}
          </Satellite.Each>
        </ul>,
      );

      act(() => readListItems(container)[1].click());
      act(() => messages$[1].text.set('Throttle up'));
      act(() => readListItems(container)[1].click());

      expect(readListTexts(container)).toEqual([
        'Launch sequence initiated (0)',
        'Throttle up (2)',
        'Liftoff (0)',
      ]);
    });
  });
  /**
   * A row is judged by what its render function read. These are the cases in which a
   * row could end up with another row's reads, or lose its own.
   */
  describe('what a row is known to have read', () => {
    it.each([
      ['a short list', 3],
      ['a long list', 600],
    ])(
      'covers a whole item read with `item$.get()`, in %s: only the changed row renders again',
      (_description, length) => {
        const messages$ = pod(
          Array.from({ length }, (_unused, index) => ({
            id: index + 1,
            text: `Message ${index + 1}`,
          })),
        );
        const rowRenderCounts = new Map<number, number>();
        const { container } = render(
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {(message$: Pod<Message>) => {
                const message = message$.get();
                rowRenderCounts.set(message.id, (rowRenderCounts.get(message.id) ?? 0) + 1);
                return <li>{message.text}</li>;
              }}
            </Satellite.Each>
          </ul>,
        );

        act(() => messages$[1].text.set('Main engine start'));

        expect(readListTexts(container)[1]).toBe('Main engine start');
        expect(rowRenderCounts.get(2)).toBe(2);
        expect(rowRenderCounts.get(1)).toBe(1);
        expect(rowRenderCounts.get(length)).toBe(1);

        // And again: the row that was built anew is followed like the first one
        act(() => messages$[1].text.set('Liftoff'));
        expect(readListTexts(container)[1]).toBe('Liftoff');
        expect(rowRenderCounts.get(2)).toBe(3);
      },
    );

    it('is not passed on to the next row when its render function throws', () => {
      const alarm$ = pod('all clear');
      const failing$ = pod(createMessages());
      const messages$ = pod(createMessages());
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      class Boundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
        override state = { failed: false };
        static getDerivedStateFromError() {
          return { failed: true };
        }
        override render() {
          return this.state.failed ? <p>failed</p> : this.props.children;
        }
      }
      const originalConsoleError = console.error;
      console.error = () => undefined;
      let container: HTMLElement;
      try {
        ({ container } = render(
          <div>
            <Boundary>
              <ul>
                <Satellite.Each pod={failing$} keyExtractor={keyOf}>
                  {() => {
                    // Reads a pod outside its item, and then fails
                    throw new Error(`cannot show the row while ${alarm$.get()}`);
                  }}
                </Satellite.Each>
              </ul>
            </Boundary>
            <ol>
              <Satellite.Each pod={messages$} keyExtractor={keyOf}>
                {(message$: Pod<Message>) => {
                  const message = message$.get();
                  rowRenderCounts[message.id] += 1;
                  return <li>{message.text}</li>;
                }}
              </Satellite.Each>
            </ol>
          </div>,
        ));
      } finally {
        console.error = originalConsoleError;
      }
      expect(container.querySelector('p')?.textContent).toBe('failed');
      expect(readListTexts(container)).toEqual(createMessages().map((message) => message.text));
      const countsAfterMount = { ...rowRenderCounts };

      // The rows of the second list read their own item and nothing else
      act(() => alarm$.set('alarm'));

      expect(rowRenderCounts).toEqual(countsAfterMount);
      expect(countSubscribers(alarm$)).toBe(0);
    });

    it('is kept when another list is rendered to a string from inside its render function', () => {
      const banner$ = pod('Mission log');
      const crew$ = pod(['Ada', 'Grace']);
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$: Pod<Message>) => {
              // Read before the inner list renders its own rows
              const banner = banner$.get();
              const crew = renderToStaticMarkup(
                <Satellite.Each pod={crew$}>
                  {(name$: Pod<string>) => <i>{name$.get()}</i>}
                </Satellite.Each>,
              );
              return (
                <li>
                  {banner}: {message$.text.get()}{' '}
                  <span dangerouslySetInnerHTML={{ __html: crew }} />
                </li>
              );
            }}
          </Satellite.Each>
        </ul>,
      );
      expect(readListTexts(container)[0]).toBe('Mission log: Launch sequence initiated AdaGrace');

      act(() => banner$.set('Flight log'));
      expect(readListTexts(container)).toEqual([
        'Flight log: Launch sequence initiated AdaGrace',
        'Flight log: Main engine start AdaGrace',
        'Flight log: Liftoff AdaGrace',
      ]);

      act(() => messages$[2].text.set('Orbit'));
      expect(readListTexts(container)[2]).toBe('Flight log: Orbit AdaGrace');
    });
  });
});
