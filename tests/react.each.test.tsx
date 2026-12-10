import React, { StrictMode } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { launchPods, pod, restorePods, type Pod } from '../src';
import { Satellite } from '../src/react';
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

describe('<Satellite.Each>', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  describe('a row that changes and then leaves the list inside one launch', () => {
    it('is not rendered again when its item is edited and the list is then cleared', () => {
      const messages$ = pod(createMessages());
      const renderCalls = { count: 0 };
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>
            {(message$) => {
              renderCalls.count += 1;
              // Would throw for a removed item: `get()` is `undefined` once it left the list
              return <li>{message$.get().text.toUpperCase()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      const renderCallsAfterMount = renderCalls.count;

      act(() => {
        launchPods(() => {
          messages$[1].text.set('Hold the countdown');
          messages$.set([]);
        });
      });

      expect(readListItems(container)).toHaveLength(0);
      expect(renderCalls.count).toBe(renderCallsAfterMount);
    });

    it('is not rendered again when its primitive item is edited and the list is then truncated', () => {
      const callsigns$ = pod(['apollo', 'gemini', 'mercury']);
      const renderedCallsigns: string[] = [];
      const { container } = render(
        <ul>
          <Satellite.Each pod={callsigns$}>
            {(callsign$) => {
              const callsign = callsign$.get().toUpperCase();
              renderedCallsigns.push(callsign);
              return <li>{callsign}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      renderedCallsigns.length = 0;

      act(() => {
        launchPods(() => {
          callsigns$[2].set('vostok');
          callsigns$.set(['apollo']);
        });
      });

      expect(readListTexts(container)).toEqual(['APOLLO']);
      expect(renderedCallsigns).toEqual([]);
    });
  });

  describe('rendering', () => {
    it('renders one row per item, in order, with no wrapper element', () => {
      const messages$ = pod(createMessages());

      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
            {(message$) => (
              <li>
                <Satellite>{message$.text}</Satellite>
              </li>
            )}
          </Satellite.Each>
        </ul>,
      );

      expect(container.innerHTML).toBe(
        '<ul><li>Launch sequence initiated</li><li>Main engine start</li><li>Liftoff</li></ul>',
      );
    });

    it("passes each item's pod, not its raw value, to the render function", () => {
      const messages$ = pod(createMessages());
      const receivedItemPods: unknown[] = [];

      render(
        <Satellite.Each pod={messages$}>
          {(message$) => {
            receivedItemPods.push(message$);
            return <li>{message$.text.get()}</li>;
          }}
        </Satellite.Each>,
      );

      expect(receivedItemPods).toHaveLength(3);
      expect(receivedItemPods[0] === messages$[0]).toBe(true);
      expect(receivedItemPods[1] === messages$[1]).toBe(true);
      expect(receivedItemPods[2] === messages$[2]).toBe(true);
    });

    it('passes the index as the second argument', () => {
      const messages$ = pod(createMessages());

      const { container } = render(
        <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
          {(message$, index) => (
            <li>
              {index}: {message$.text.get()}
            </li>
          )}
        </Satellite.Each>,
      );

      expect(readListTexts(container)).toEqual([
        '0: Launch sequence initiated',
        '1: Main engine start',
        '2: Liftoff',
      ]);
    });

    it('re-renders rows with a new closure value when the parent passes a new render function', () => {
      const feed$ = pod({ messages: createMessages().slice(0, 1), count: 1 });
      function MessageFeed({ localVar }: { localVar: string }) {
        return (
          <div>
            <Satellite.Each pod={feed$.messages} keyExtractor={(message) => message.id}>
              {(message$) => (
                <p>
                  <Satellite>{message$.text}</Satellite> {localVar}
                </p>
              )}
            </Satellite.Each>
          </div>
        );
      }
      const { container, rerender } = render(<MessageFeed localVar="first" />);
      expect(container.innerHTML).toBe('<div><p>Launch sequence initiated first</p></div>');

      rerender(<MessageFeed localVar="second" />);

      expect(container.innerHTML).toBe('<div><p>Launch sequence initiated second</p></div>');
    });

    it('renders nothing for a null list, and renders rows once the list is set', () => {
      const messages$ = pod<Message[] | null>(null);
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      expect(container.innerHTML).toBe('<ul></ul>');

      act(() => messages$.set(createMessages()));

      expect(readListItems(container)).toHaveLength(3);
    });

    it('renders nothing for an undefined list, and renders rows once the list is set', () => {
      const messages$ = pod<Message[] | undefined>(undefined);
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      expect(container.innerHTML).toBe('<ul></ul>');

      act(() => messages$.set(createMessages()));

      expect(readListTexts(container)).toEqual([
        'Launch sequence initiated',
        'Main engine start',
        'Liftoff',
      ]);
    });

    it('accepts a read-only list, hands rows read-only item pods, and keeps them updating', () => {
      const messages$ = pod(createMessages());
      const receivedItemPods: object[] = [];
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$.readonly()} keyExtractor={(message) => message.id}>
            {(message$) => {
              receivedItemPods.push(message$);
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() => messages$[0].text.set('Countdown'));

      expect(readListItems(container)[0].textContent).toBe('Countdown');
      expect(receivedItemPods.length).toBeGreaterThan(0);
      for (const itemPod of receivedItemPods) {
        expect((itemPod as Record<string, unknown>).set).toBeUndefined();
      }
    });

    it('hands read-only item pods to rows of a reducer-style list built with Object.create(list$.readonly())', () => {
      const messages$ = pod(createMessages());
      const messageLog$ = Object.create(messages$.readonly(), {
        clear: { value: () => messages$.set([]) },
      }) as ReturnType<typeof messages$.readonly> & { clear(): void };
      const receivedItemPods: object[] = [];
      const { container } = render(
        <ul>
          <Satellite.Each pod={messageLog$}>
            {(message$) => {
              receivedItemPods.push(message$);
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() => messages$[1].text.set('Throttle up'));

      expect(readListTexts(container)).toEqual([
        'Launch sequence initiated',
        'Throttle up',
        'Liftoff',
      ]);
      expect(receivedItemPods.length).toBeGreaterThan(0);
      for (const itemPod of receivedItemPods) {
        expect((itemPod as Record<string, unknown>).set).toBeUndefined();
      }
    });

    it('hands writable item pods to rows of a writable list', () => {
      const messages$ = pod(createMessages());
      const receivedItemPods: Array<Pod<Message>> = [];
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>
            {(message$) => {
              receivedItemPods.push(message$);
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );

      for (const itemPod of receivedItemPods) {
        expect(typeof itemPod.set).toBe('function');
      }
      act(() => receivedItemPods[2].set({ id: 4, text: 'Orbit' }));

      expect(readListItems(container)[2].textContent).toBe('Orbit');
    });
  });

  describe('with a keyExtractor (keyed rows)', () => {
    it("re-renders only the changed item's row, not the container, the parent, or sibling rows", () => {
      const renderCounts = { feed: 0, keyExtractor: 0 };
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      const messages$ = pod(createMessages());
      function Feed() {
        renderCounts.feed += 1;
        return (
          <ul>
            <Satellite.Each
              pod={messages$}
              keyExtractor={(message) => {
                // Called once per item whenever the container renders
                renderCounts.keyExtractor += 1;
                return message.id;
              }}
            >
              {(message$) => {
                rowRenderCounts[message$.id.peek()] += 1;
                return <li>{message$.text.get()}</li>;
              }}
            </Satellite.Each>
          </ul>
        );
      }
      const { container } = render(<Feed />);
      expect(rowRenderCounts).toEqual({ 1: 1, 2: 1, 3: 1 });
      const countsAfterMount = { ...renderCounts };
      const rowCountsAfterMount = { ...rowRenderCounts };

      act(() => messages$[2].text.set('hi'));

      expect(readListItems(container)[2].textContent).toBe('hi');
      expect(renderCounts).toEqual(countsAfterMount);
      expect(rowRenderCounts[1]).toBe(rowCountsAfterMount[1]);
      expect(rowRenderCounts[2]).toBe(rowCountsAfterMount[2]);
      expect(rowRenderCounts[3]).toBe(rowCountsAfterMount[3] + 1);
    });

    it('re-keys the row of an item that is replaced wholesale, and asks for no other key again', () => {
      const keyExtractorCalls = { count: 0 };
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each
            pod={messages$}
            keyExtractor={(message) => {
              keyExtractorCalls.count += 1;
              return message.id;
            }}
          >
            {(message$) => (
              <li>
                {message$.id.get()}: {message$.text.get()}
              </li>
            )}
          </Satellite.Each>
        </ul>,
      );
      const callsAfterMount = keyExtractorCalls.count;
      const rowsBefore = Array.from(container.querySelectorAll('li'));

      act(() => messages$[1].set({ id: 99, text: 'Abort' }));

      // The container re-rendered: the replaced item got a new key, so a new row
      const rowsAfter = Array.from(container.querySelectorAll('li'));
      expect(keyExtractorCalls.count).toBe(callsAfterMount + 1);
      expect(rowsAfter[1]).not.toBe(rowsBefore[1]);
      expect(rowsAfter[0]).toBe(rowsBefore[0]);
      expect(rowsAfter[2]).toBe(rowsBefore[2]);
      expect(readListTexts(container)).toEqual([
        '1: Launch sequence initiated',
        '99: Abort',
        '3: Liftoff',
      ]);
    });

    it('updates a <Satellite> leaf inside a row without re-rendering the row', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
            {(message$) => {
              rowRenderCounts[message$.id.peek()] += 1;
              return (
                <li>
                  <Satellite>{message$.text}</Satellite>
                </li>
              );
            }}
          </Satellite.Each>
        </ul>,
      );
      const rowCountsAfterMount = { ...rowRenderCounts };

      act(() => messages$[1].text.set('Throttle up'));

      expect(readListItems(container)[1].textContent).toBe('Throttle up');
      expect(rowRenderCounts).toEqual(rowCountsAfterMount);
    });

    it('adds a row on push without re-rendering the existing rows', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
            {(message$) => {
              rowRenderCounts[message$.id.peek()] += 1;
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      const rowCountsAfterMount = { ...rowRenderCounts };

      act(() => {
        messages$.push({ id: 4, text: 'Orbit' });
      });

      expect(readListTexts(container)).toEqual([
        'Launch sequence initiated',
        'Main engine start',
        'Liftoff',
        'Orbit',
      ]);
      expect(rowRenderCounts[1]).toBe(rowCountsAfterMount[1]);
      expect(rowRenderCounts[2]).toBe(rowCountsAfterMount[2]);
      expect(rowRenderCounts[3]).toBe(rowCountsAfterMount[3]);
      expect(rowRenderCounts[4]).toBe(1);
    });

    it('keeps each DOM node with its key when the list is reordered', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      const [launchRow, engineRow, liftoffRow] = readListItems(container);

      act(() => messages$.set([...messages$.peek()].reverse()));

      const reorderedRows = readListItems(container);
      expect(reorderedRows[0]).toBe(liftoffRow);
      expect(reorderedRows[1]).toBe(engineRow);
      expect(reorderedRows[2]).toBe(launchRow);
      expect(readListTexts(container)).toEqual([
        'Liftoff',
        'Main engine start',
        'Launch sequence initiated',
      ]);
    });

    it('keeps the DOM node of a row that survives while the first and the last item are replaced', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      const [launchRow, engineRow, liftoffRow] = readListItems(container);
      const [, engine] = messages$.peek();

      act(() => messages$.set([{ id: 8, text: 'Hold' }, engine, { id: 9, text: 'Scrub' }]));

      const rows = readListItems(container);
      expect(rows[1]).toBe(engineRow);
      expect(rows[0]).not.toBe(launchRow);
      expect(rows[2]).not.toBe(liftoffRow);
      expect(readListTexts(container)).toEqual(['Hold', 'Main engine start', 'Scrub']);
    });

    it('gives every row a new DOM node when no item of the list survives', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      const rowsBefore = readListItems(container);

      act(() =>
        messages$.set([
          { id: 11, text: 'Stage one' },
          { id: 12, text: 'Stage two' },
          { id: 13, text: 'Stage three' },
        ]),
      );

      const rowsAfter = readListItems(container);
      expect(rowsAfter.some((row) => rowsBefore.includes(row))).toBe(false);
      expect(readListTexts(container)).toEqual(['Stage one', 'Stage two', 'Stage three']);
    });

    it('keeps rows in order through emptying, refilling and appending', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <li>before</li>
          <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
          <li>after</li>
        </ul>,
      );

      act(() => messages$.set([]));
      expect(readListTexts(container)).toEqual(['before', 'after']);

      act(() => messages$.set([{ id: 21, text: 'Refilled' }]));
      act(() => messages$.push({ id: 22, text: 'Appended' }));

      expect(readListTexts(container)).toEqual(['before', 'Refilled', 'Appended', 'after']);
    });

    it('treats a number key and the same key as a string as one row', () => {
      const entries$ = pod<Array<{ key: number | string; text: string }>>([
        { key: 1, text: 'first' },
        { key: 2, text: 'second' },
      ]);
      const { container } = render(
        <ul>
          <Satellite.Each pod={entries$} keyExtractor={(entry) => entry.key}>
            {(entry$) => <li>{entry$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      const [firstRow, secondRow] = readListItems(container);

      act(() =>
        entries$.set([
          { key: '2', text: 'second' },
          { key: '1', text: 'first' },
        ]),
      );

      const rows = readListItems(container);
      expect(rows[0]).toBe(secondRow);
      expect(rows[1]).toBe(firstRow);
    });

    it('asks for every key again when the parent passes a different keyExtractor', () => {
      const messages$ = pod(createMessages());
      function Feed({ prefix }: { prefix: string }) {
        return (
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={(message) => `${prefix}${message.id}`}>
              {(message$) => <li>{message$.text.get()}</li>}
            </Satellite.Each>
          </ul>
        );
      }
      const { container, rerender } = render(<Feed prefix="a" />);
      const rowsBefore = readListItems(container);

      rerender(<Feed prefix="b" />);

      // Every key changed, so every row is a new row
      const rowsAfter = readListItems(container);
      expect(rowsAfter.some((row) => rowsBefore.includes(row))).toBe(false);
      expect(readListTexts(container)).toEqual([
        'Launch sequence initiated',
        'Main engine start',
        'Liftoff',
      ]);
    });

    it('recomputes keys that are made from the index when an item is removed', () => {
      const keysAskedFor: number[] = [];
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each
            pod={messages$}
            keyExtractor={(_message, index) => {
              keysAskedFor.push(index);
              return index;
            }}
          >
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      keysAskedFor.length = 0;

      act(() => {
        messages$.remove((message) => message.id === 1);
      });

      expect(keysAskedFor).toEqual([0, 1]);
      expect(readListTexts(container)).toEqual(['Main engine start', 'Liftoff']);
    });

    it('re-evaluates every row exactly once when the parent passes a new children function', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      const messages$ = pod(createMessages());
      function Feed({ suffix }: { suffix: string }) {
        return (
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
              {(message$) => {
                rowRenderCounts[message$.id.peek()] += 1;
                return (
                  <li>
                    {message$.text.get()}
                    {suffix}
                  </li>
                );
              }}
            </Satellite.Each>
          </ul>
        );
      }
      const { container, rerender } = render(<Feed suffix="!" />);

      rerender(<Feed suffix="?" />);

      expect(rowRenderCounts).toEqual({ 1: 2, 2: 2, 3: 2 });
      expect(readListItems(container)[0].textContent).toBe('Launch sequence initiated?');
    });

    it('does not re-evaluate rows when the parent re-renders with the same children function', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      const messages$ = pod(createMessages());
      const renderRow = (message$: Pod<Message>) => {
        rowRenderCounts[message$.id.peek()] += 1;
        return <li>{message$.text.get()}</li>;
      };
      function Feed({ title }: { title: string }) {
        return (
          <section>
            <h2>{title}</h2>
            <ul>
              <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
                {renderRow}
              </Satellite.Each>
            </ul>
          </section>
        );
      }
      const { container, rerender } = render(<Feed title="Mission log" />);

      rerender(<Feed title="Flight log" />);

      expect(container.querySelector('h2')?.textContent).toBe('Flight log');
      expect(rowRenderCounts).toEqual({ 1: 1, 2: 1, 3: 1 });
    });
  });

  describe('without a keyExtractor (recycled rows)', () => {
    it('updates in place only the rows whose content differs when the list is replaced', () => {
      const rowRenderCounts = [0, 0, 0];
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>
            {(message$, index) => {
              rowRenderCounts[index] += 1;
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      const rowsAfterMount = readListItems(container);

      // Every item is a new object; only the middle one has different content
      const replacementMessages = createMessages();
      replacementMessages[1] = { id: 5, text: 'Hold' };
      act(() => messages$.set(replacementMessages));

      const rowsAfterReplace = readListItems(container);
      expect(rowsAfterReplace[0]).toBe(rowsAfterMount[0]);
      expect(rowsAfterReplace[1]).toBe(rowsAfterMount[1]);
      expect(rowsAfterReplace[2]).toBe(rowsAfterMount[2]);
      expect(rowsAfterReplace[1].textContent).toBe('Hold');
      expect(rowRenderCounts).toEqual([1, 2, 1]);
    });

    it('updates in place just the two rows involved when two items are swapped', () => {
      const rowRenderCounts = [0, 0, 0, 0];
      const messages$ = pod([...createMessages(), { id: 4, text: 'Orbit' }]);
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>
            {(message$, index) => {
              rowRenderCounts[index] += 1;
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      const rowsAfterMount = readListItems(container);

      act(() => {
        const [launch, engine, liftoff, orbit] = messages$.peek();
        messages$.set([liftoff, engine, launch, orbit]);
      });

      // Unlike keyed rows, the DOM nodes stay where they are and their content changes
      const rowsAfterSwap = readListItems(container);
      expect(rowsAfterSwap[0]).toBe(rowsAfterMount[0]);
      expect(rowsAfterSwap[2]).toBe(rowsAfterMount[2]);
      expect(readListTexts(container)).toEqual([
        'Liftoff',
        'Main engine start',
        'Launch sequence initiated',
        'Orbit',
      ]);
      expect(rowRenderCounts).toEqual([2, 1, 2, 1]);
    });

    it('re-renders the container to add and remove rows when the length changes', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        messages$.push({ id: 4, text: 'Orbit' });
      });
      expect(readListTexts(container)).toEqual([
        'Launch sequence initiated',
        'Main engine start',
        'Liftoff',
        'Orbit',
      ]);

      act(() => messages$.set(createMessages().slice(0, 2)));
      expect(readListTexts(container)).toEqual(['Launch sequence initiated', 'Main engine start']);
    });

    it('keeps lists of primitives positional: removing the first item shifts content through the rows', () => {
      const renderedCallsigns: Array<string | undefined> = [];
      const callsigns$ = pod(['Alpha', 'Bravo', 'Charlie']);
      const { container } = render(
        <ul>
          <Satellite.Each pod={callsigns$}>
            {(callsign$) => {
              const callsign = callsign$.get();
              renderedCallsigns.push(callsign);
              return <li>{callsign}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      const [firstRow, secondRow] = readListItems(container);
      renderedCallsigns.length = 0;

      act(() => {
        callsigns$.remove((callsign) => callsign === 'Alpha');
      });

      const remainingRows = readListItems(container);
      expect(remainingRows).toHaveLength(2);
      expect(remainingRows[0]).toBe(firstRow);
      expect(remainingRows[1]).toBe(secondRow);
      expect(readListTexts(container)).toEqual(['Bravo', 'Charlie']);
      // The rows at positions 0 and 1 re-rendered with new content; the last row never saw `undefined`
      expect(renderedCallsigns).toEqual(['Bravo', 'Charlie']);
    });
  });

  describe('item pods follow their items when the list resizes', () => {
    function renderTrackedFeed(
      messages$: Pod<Message[]>,
      keyed: boolean,
      rowRenderCounts: Record<number, number>,
    ): HTMLElement {
      const renderRow = (message$: Pod<Message>) => {
        rowRenderCounts[message$.id.peek()] = (rowRenderCounts[message$.id.peek()] ?? 0) + 1;
        return <li>{message$.text.get()}</li>;
      };
      const { container } = render(
        <ul>
          {keyed ? (
            <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
              {renderRow}
            </Satellite.Each>
          ) : (
            <Satellite.Each pod={messages$}>{renderRow}</Satellite.Each>
          )}
        </ul>,
      );
      return container;
    }

    for (const mode of ['keyed', 'recycled'] as const) {
      describe(`with ${mode} rows`, () => {
        it('keeps the same item pod, the same DOM node and no re-render for every row surviving a removal', () => {
          const rowRenderCounts: Record<number, number> = {};
          const messages$ = pod(createMessages());
          const launch$ = messages$[0];
          const liftoff$ = messages$[2];
          const container = renderTrackedFeed(messages$, mode === 'keyed', rowRenderCounts);
          const [launchRow, , liftoffRow] = readListItems(container);

          act(() => {
            messages$.remove((message) => message.id === 2);
          });

          expect(messages$[0] === launch$).toBe(true);
          expect(messages$[1] === liftoff$).toBe(true);
          const remainingRows = readListItems(container);
          expect(remainingRows).toHaveLength(2);
          expect(remainingRows[0]).toBe(launchRow);
          expect(remainingRows[1]).toBe(liftoffRow);
          expect(readListTexts(container)).toEqual(['Launch sequence initiated', 'Liftoff']);
          expect(rowRenderCounts).toEqual({ 1: 1, 2: 1, 3: 1 });
        });

        it('keeps the same item pod, the same DOM node and no re-render for every existing row when an item is inserted at the front', () => {
          const rowRenderCounts: Record<number, number> = {};
          const messages$ = pod(createMessages());
          const launch$ = messages$[0];
          const liftoff$ = messages$[2];
          const container = renderTrackedFeed(messages$, mode === 'keyed', rowRenderCounts);
          const [launchRow, engineRow, liftoffRow] = readListItems(container);

          act(() => messages$.set([{ id: 0, text: 'Countdown' }, ...messages$.peek()]));

          expect(messages$[1] === launch$).toBe(true);
          expect(messages$[3] === liftoff$).toBe(true);
          const rows = readListItems(container);
          expect(rows).toHaveLength(4);
          expect(rows[1]).toBe(launchRow);
          expect(rows[2]).toBe(engineRow);
          expect(rows[3]).toBe(liftoffRow);
          expect(readListTexts(container)).toEqual([
            'Countdown',
            'Launch sequence initiated',
            'Main engine start',
            'Liftoff',
          ]);
          expect(rowRenderCounts).toEqual({ 0: 1, 1: 1, 2: 1, 3: 1 });
        });

        it('still updates a surviving row when its item changes after a removal', () => {
          const rowRenderCounts: Record<number, number> = {};
          const messages$ = pod(createMessages());
          const container = renderTrackedFeed(messages$, mode === 'keyed', rowRenderCounts);

          act(() => {
            messages$.remove((message) => message.id === 1);
          });
          act(() => messages$[1].text.set('Orbit'));

          expect(readListTexts(container)).toEqual(['Main engine start', 'Orbit']);
          expect(rowRenderCounts).toEqual({ 1: 1, 2: 1, 3: 2 });
        });
      });
    }
  });

  describe('the index argument', () => {
    it('is -1 for a render function that declares only the item pod', () => {
      const receivedIndexes: number[] = [];
      const messages$ = pod(createMessages());

      render(
        <Satellite.Each pod={messages$}>
          {function renderRow(message$: Pod<Message>) {
            // `renderRow.length` is 1, yet `arguments` still shows what was actually passed
            receivedIndexes.push(arguments[1] as number);
            return <li>{message$.text.get()}</li>;
          }}
        </Satellite.Each>,
      );

      expect(receivedIndexes).toEqual([-1, -1, -1]);
    });

    it('spares rows of a one-parameter render function a re-render when their position shifts', () => {
      const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
            {(message$) => {
              rowRenderCounts[message$.id.peek()] += 1;
              return <li>{message$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        messages$.remove((message) => message.id === 1);
      });

      expect(readListTexts(container)).toEqual(['Main engine start', 'Liftoff']);
      expect(rowRenderCounts).toEqual({ 1: 1, 2: 1, 3: 1 });
    });

    for (const mode of ['keyed', 'recycled'] as const) {
      it(`re-renders shifted ${mode} rows of a two-parameter render function with their new index`, () => {
        const rowRenderCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
        const messages$ = pod(createMessages());
        const renderRow = (message$: Pod<Message>, index: number) => {
          rowRenderCounts[message$.id.peek()] += 1;
          return (
            <li>
              {index}: {message$.text.get()}
            </li>
          );
        };
        const { container } = render(
          <ul>
            {mode === 'keyed' ? (
              <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
                {renderRow}
              </Satellite.Each>
            ) : (
              <Satellite.Each pod={messages$}>{renderRow}</Satellite.Each>
            )}
          </ul>,
        );
        const liftoffRow = readListItems(container)[2];

        act(() => {
          messages$.remove((message) => message.id === 1);
        });

        expect(readListItems(container)[1]).toBe(liftoffRow);
        expect(readListTexts(container)).toEqual(['0: Main engine start', '1: Liftoff']);
        expect(rowRenderCounts).toEqual({ 1: 1, 2: 2, 3: 2 });
      });
    }

    it('passes the real index to a render function that declares no parameters', () => {
      const receivedIndexes: unknown[] = [];
      const messages$ = pod(createMessages());

      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>
            {(...rowArguments: [Pod<Message>, number]) => {
              receivedIndexes.push(rowArguments[1]);
              return <li>{rowArguments[0].text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );

      expect(receivedIndexes).toEqual([0, 1, 2]);
      expect(readListItems(container)).toHaveLength(3);
    });
  });

  describe('rows whose item left the list', () => {
    /** A row that reads `message$.get().text` would throw if it were rendered for a removed item. */
    function renderStrictFeed(
      messages$: Pod<Message[] | null>,
      keyed: boolean,
      renderedIds: number[],
    ): HTMLElement {
      const renderRow = (message$: Pod<Message>) => {
        const message = message$.get();
        renderedIds.push(message.id);
        return <li>{message.text}</li>;
      };
      const { container } = render(
        <ul>
          {keyed ? (
            <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
              {renderRow}
            </Satellite.Each>
          ) : (
            <Satellite.Each pod={messages$}>{renderRow}</Satellite.Each>
          )}
        </ul>,
      );
      return container;
    }

    for (const mode of ['keyed', 'recycled'] as const) {
      describe(`with ${mode} rows`, () => {
        it('never renders the row of an item removed from the middle again', () => {
          const renderedIds: number[] = [];
          const messages$ = pod<Message[] | null>(createMessages());
          const container = renderStrictFeed(messages$, mode === 'keyed', renderedIds);
          renderedIds.length = 0;

          act(() => {
            messages$.remove((message) => message.id === 2);
          });

          expect(readListTexts(container)).toEqual(['Launch sequence initiated', 'Liftoff']);
          expect(renderedIds).toEqual([]);
        });

        it('never renders the rows of a cleared list again', () => {
          const renderedIds: number[] = [];
          const messages$ = pod<Message[] | null>(createMessages());
          const container = renderStrictFeed(messages$, mode === 'keyed', renderedIds);
          renderedIds.length = 0;

          act(() => messages$.set([]));

          expect(container.innerHTML).toBe('<ul></ul>');
          expect(renderedIds).toEqual([]);
        });

        it('never renders the rows cut off by a truncation again', () => {
          const renderedIds: number[] = [];
          const messages$ = pod<Message[] | null>(createMessages());
          const container = renderStrictFeed(messages$, mode === 'keyed', renderedIds);
          renderedIds.length = 0;

          act(() => messages$.set((messages$.peek() ?? []).slice(0, 1)));

          expect(readListTexts(container)).toEqual(['Launch sequence initiated']);
          expect(renderedIds).toEqual([]);
        });

        it('never renders any row again once the list is no longer an array', () => {
          const renderedIds: number[] = [];
          const messages$ = pod<Message[] | null>(createMessages());
          const container = renderStrictFeed(messages$, mode === 'keyed', renderedIds);
          renderedIds.length = 0;

          act(() => messages$.set(null));

          expect(container.innerHTML).toBe('<ul></ul>');
          expect(renderedIds).toEqual([]);
        });
      });
    }

    describe('with a list of primitives (rows stay positional)', () => {
      /** `callsign$.get().toUpperCase()` would throw if a row rendered past the end of the list. */
      function renderCallsigns(
        callsigns$: Pod<string[]>,
        renderedCallsigns: string[],
      ): HTMLElement {
        const { container } = render(
          <ul>
            <Satellite.Each pod={callsigns$}>
              {(callsign$) => {
                const callsign = callsign$.get().toUpperCase();
                renderedCallsigns.push(callsign);
                return <li>{callsign}</li>;
              }}
            </Satellite.Each>
          </ul>,
        );
        return container;
      }

      it('never renders the rows cut off by a truncation again', () => {
        const renderedCallsigns: string[] = [];
        const callsigns$ = pod(['Alpha', 'Bravo', 'Charlie']);
        const container = renderCallsigns(callsigns$, renderedCallsigns);
        renderedCallsigns.length = 0;

        act(() => callsigns$.set(callsigns$.peek().slice(0, 1)));

        expect(readListTexts(container)).toEqual(['ALPHA']);
        expect(renderedCallsigns).toEqual([]);
      });

      it('never renders the rows of a cleared list again', () => {
        const renderedCallsigns: string[] = [];
        const callsigns$ = pod(['Alpha', 'Bravo', 'Charlie']);
        const container = renderCallsigns(callsigns$, renderedCallsigns);
        renderedCallsigns.length = 0;

        act(() => callsigns$.set([]));

        expect(container.innerHTML).toBe('<ul></ul>');
        expect(renderedCallsigns).toEqual([]);
      });
    });
  });

  describe('cleanup', () => {
    it('keeps updating keyed rows inside <StrictMode> and leaves no subscriptions after unmount', () => {
      const messages$ = pod(createMessages());
      const { container, unmount } = render(
        <StrictMode>
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
              {(message$) => (
                <li>
                  <Satellite>{message$.text}</Satellite>
                </li>
              )}
            </Satellite.Each>
          </ul>
        </StrictMode>,
      );
      act(() => messages$[0].text.set('Countdown'));
      expect(readListItems(container)[0].textContent).toBe('Countdown');

      unmount();

      expect(countSubscribers(messages$)).toBe(0);
      expect(countSubscribers(messages$[0].text)).toBe(0);
      expect(countSubscribers(messages$[2].text)).toBe(0);
    });

    it('keeps updating recycled rows inside <StrictMode> and leaves no subscriptions after unmount', () => {
      const messages$ = pod(createMessages());
      const { container, unmount } = render(
        <StrictMode>
          <ul>
            <Satellite.Each pod={messages$}>
              {(message$) => <li>{message$.text.get()}</li>}
            </Satellite.Each>
          </ul>
        </StrictMode>,
      );
      act(() => {
        messages$.push({ id: 4, text: 'Orbit' });
      });
      expect(readListItems(container)).toHaveLength(4);

      unmount();

      expect(countSubscribers(messages$.length)).toBe(0);
      expect(countSubscribers(messages$[0].text)).toBe(0);
      expect(countSubscribers(messages$[3].text)).toBe(0);
    });
  });
});
