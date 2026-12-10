import React, { StrictMode } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { launchPods, pod, restorePods, type Pod } from '../src';
import { Satellite, usePodValue } from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

interface Message {
  id: number;
  text: string;
}

/**
 * Long enough that a few changed rows are told to render one by one, from a commit,
 * while a launch that changes a hundred of them has the list build them anew in the
 * render that is running (see `ROWS_PER_REBUILT_ROW` in src/react/rowList.ts). The
 * short lists of the other test files always take the second way.
 */
const LONG_LIST_LENGTH = 600;

/** A fresh list for every test, so no test can see another test's state. */
function createMessages(count: number = LONG_LIST_LENGTH): Message[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    text: `Message ${index + 1}`,
  }));
}

function readListTexts(container: HTMLElement): Array<string | null> {
  return Array.from(container.querySelectorAll('li')).map((item) => item.textContent);
}

const keyOf = (message: Message) => message.id;

/** A render function that counts how often each row rendered, by the id of its item. */
function createCountingRow() {
  const renderCounts = new Map<number, number>();
  function renderRow(message$: Pod<Message>) {
    const id = message$.id.peek();
    renderCounts.set(id, (renderCounts.get(id) ?? 0) + 1);
    return <li>{message$.text.get()}</li>;
  }
  /** The ids of the rows that rendered more than once, with how often they rendered. */
  function readRowsRenderedAgain(): Array<[number, number]> {
    return Array.from(renderCounts).filter(([, count]) => count > 1);
  }
  return { renderRow, readRowsRenderedAgain };
}

describe('<Satellite.Each> with a long list', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  describe('when one row changes', () => {
    it('renders that row once more, and no other row', () => {
      const { renderRow, readRowsRenderedAgain } = createCountingRow();
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {renderRow}
          </Satellite.Each>
        </ul>,
      );

      act(() => messages$[299].text.set('Engines nominal'));

      expect(readListTexts(container)[299]).toBe('Engines nominal');
      expect(readRowsRenderedAgain()).toEqual([[300, 2]]);
    });

    it('does not render the row for a change it did not read', () => {
      const { renderRow, readRowsRenderedAgain } = createCountingRow();
      const messages$ = pod(createMessages());
      render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {renderRow}
          </Satellite.Each>
        </ul>,
      );

      act(() => messages$[299].id.set(300));

      expect(readRowsRenderedAgain()).toEqual([]);
    });

    it('renders it once when several of the pods it read change in one launch', () => {
      let changedRowRenderCount = 0;
      const crew$ = pod(
        createMessages().map((message) => ({ id: message.id, first: 'Sally', last: 'Ride' })),
      );
      const { container } = render(
        <ul>
          <Satellite.Each pod={crew$} keyExtractor={(member) => member.id}>
            {(member$) => {
              if (member$.id.peek() === 300) {
                changedRowRenderCount += 1;
              }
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
          crew$[299].first.set('Mae');
          crew$[299].last.set('Jemison');
        });
      });

      expect(readListTexts(container)[299]).toBe('Mae Jemison');
      expect(changedRowRenderCount).toBe(2);
    });

    it('renders each of a few changed rows once', () => {
      const { renderRow, readRowsRenderedAgain } = createCountingRow();
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {renderRow}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          messages$[0].text.set('First');
          messages$[299].text.set('Middle');
          messages$[599].text.set('Last');
        });
      });

      const texts = readListTexts(container);
      expect([texts[0], texts[299], texts[599]]).toEqual(['First', 'Middle', 'Last']);
      expect(readRowsRenderedAgain()).toEqual([
        [1, 2],
        [300, 2],
        [600, 2],
      ]);
    });

    it('does not ask its key function again', () => {
      let keyFunctionCallCount = 0;
      const countingKeyOf = (message: Message) => {
        keyFunctionCallCount += 1;
        return message.id;
      };
      const messages$ = pod(createMessages());
      render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={countingKeyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => messages$[299].text.set('Engines nominal'));

      expect(keyFunctionCallCount).toBe(LONG_LIST_LENGTH);
    });

    it.runIf(typeof React.startTransition === 'function')(
      'updates the row at once, together with every other reader, for a write made in a transition',
      () => {
        const messages$ = pod(createMessages());
        function ChangedText() {
          return <h2>{usePodValue(messages$[299].text)}</h2>;
        }
        const { container } = render(
          <div>
            <ChangedText />
            <ul>
              <Satellite.Each pod={messages$} keyExtractor={keyOf}>
                {(message$) => <li>{message$.text.get()}</li>}
              </Satellite.Each>
            </ul>
          </div>,
        );

        act(() => {
          React.startTransition(() => {
            messages$[299].text.set('Go');
          });
        });

        expect(container.querySelector('h2')?.textContent).toBe('Go');
        expect(readListTexts(container)[299]).toBe('Go');
      },
    );

    it('is not rendered a second time for a change it already showed when it rendered for its own state', () => {
      let changedRowRenderCount = 0;
      let setChangedRowClicks: (clicks: number) => void = () => undefined;
      const messages$ = pod(createMessages());
      let writeDuringNextRender: () => void = () => undefined;
      function EarlyWriter() {
        const [isWriting, setIsWriting] = React.useState(false);
        writeDuringNextRender = () => setIsWriting(true);
        // Not something to do in an app; it changes the item after its row got in
        // line and before that row renders for a state change of its own
        if (isWriting && messages$[299].text.peek() !== 'Throttle up') {
          messages$[299].text.set('Throttle up');
        }
        return null;
      }
      function StatefulRow(message$: Pod<Message>) {
        'use no memo'; // Reads a pod, which React cannot see: it must run on every render
        const [clicks, setClicks] = React.useState(0);
        if (message$.id.peek() === 300) {
          changedRowRenderCount += 1;
          setChangedRowClicks = setClicks;
        }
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
        setChangedRowClicks(1);
      });

      expect(readListTexts(container)[299]).toBe('Throttle up (1)');
      // Before React 19 the row is told from `<RowWaker>`'s commit, and skips the change
      // its own render already showed: mounted, then that render. From React 19 on, a
      // row is told as its item is written (see `RowList.run`), which here is in the
      // middle of another component's render: React keeps such a request for the pass
      // after this one, so the row renders once more there (React warns about the write,
      // as it does for every reader of a pod written during a render)
      expect(changedRowRenderCount).toBe(
        typeof (React as { use?: unknown }).use === 'function' ? 3 : 2,
      );
    });

    it('does not render a row whose item left the list in the same launch', () => {
      const { renderRow, readRowsRenderedAgain } = createCountingRow();
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {renderRow}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          messages$[299].text.set('Never shown');
          messages$.remove((message) => message.id === 300);
        });
      });

      expect(readListTexts(container)).toHaveLength(LONG_LIST_LENGTH - 1);
      expect(readListTexts(container)).not.toContain('Never shown');
      expect(readRowsRenderedAgain()).toEqual([]);
    });

    it('shows the change under <StrictMode>', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <StrictMode>
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {(message$) => <li>{message$.text.get()}</li>}
            </Satellite.Each>
          </ul>
        </StrictMode>,
      );

      act(() => messages$[299].text.set('Engines nominal'));
      act(() => messages$[299].text.set('Throttle up'));

      expect(readListTexts(container)[299]).toBe('Throttle up');
    });

    it('shows the change in a list without a key function', () => {
      const { renderRow, readRowsRenderedAgain } = createCountingRow();
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>{renderRow}</Satellite.Each>
        </ul>,
      );

      act(() => messages$[299].text.set('Engines nominal'));

      expect(readListTexts(container)[299]).toBe('Engines nominal');
      expect(readRowsRenderedAgain()).toEqual([[300, 2]]);
    });
  });

  describe('when many rows change in one launch', () => {
    /** Writes a new text to every sixth row: a hundred rows of six hundred. */
    function changeEverySixthRow(messages$: Pod<Message[]>, text: string): void {
      launchPods(() => {
        for (let index = 0; index < LONG_LIST_LENGTH; index += 6) {
          messages$[index].text.set(text);
        }
      });
    }

    it('renders each changed row once more, and no other row', () => {
      const { renderRow, readRowsRenderedAgain } = createCountingRow();
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {renderRow}
          </Satellite.Each>
        </ul>,
      );

      act(() => changeEverySixthRow(messages$, 'Changed'));

      const texts = readListTexts(container);
      expect(texts.filter((text) => text === 'Changed')).toHaveLength(100);
      expect([texts[0], texts[1], texts[6]]).toEqual(['Changed', 'Message 2', 'Changed']);
      expect(readRowsRenderedAgain()).toHaveLength(100);
      expect(readRowsRenderedAgain().every(([, count]) => count === 2)).toBe(true);
    });

    it('renders them once more for the next launch as well', () => {
      const { renderRow, readRowsRenderedAgain } = createCountingRow();
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {renderRow}
          </Satellite.Each>
        </ul>,
      );

      act(() => changeEverySixthRow(messages$, 'Changed'));
      act(() => changeEverySixthRow(messages$, 'Changed again'));

      expect(readListTexts(container).filter((text) => text === 'Changed again')).toHaveLength(100);
      expect(readRowsRenderedAgain().every(([, count]) => count === 3)).toBe(true);
    });

    it('does not ask the key function again', () => {
      let keyFunctionCallCount = 0;
      const countingKeyOf = (message: Message) => {
        keyFunctionCallCount += 1;
        return message.id;
      };
      const messages$ = pod(createMessages());
      render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={countingKeyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => changeEverySixthRow(messages$, 'Changed'));

      expect(keyFunctionCallCount).toBe(LONG_LIST_LENGTH);
    });

    it('keeps the state a changed row holds', () => {
      let setFirstRowClicks: (clicks: number) => void = () => undefined;
      const messages$ = pod(createMessages());
      function StatefulRow(message$: Pod<Message>) {
        'use no memo'; // Reads a pod, which React cannot see: it must run on every render
        const [clicks, setClicks] = React.useState(0);
        if (message$.id.peek() === 1) {
          setFirstRowClicks = setClicks;
        }
        return (
          <li>
            {message$.text.get()} ({clicks})
          </li>
        );
      }
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {StatefulRow}
          </Satellite.Each>
        </ul>,
      );
      act(() => setFirstRowClicks(3));

      act(() => changeEverySixthRow(messages$, 'Changed'));

      expect(readListTexts(container)[0]).toBe('Changed (3)');
    });

    it('keeps each row attached to its item afterwards', () => {
      const { renderRow, readRowsRenderedAgain } = createCountingRow();
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {renderRow}
          </Satellite.Each>
        </ul>,
      );
      act(() => changeEverySixthRow(messages$, 'Changed'));

      act(() => messages$[0].text.set('Changed alone'));

      expect(readListTexts(container)[0]).toBe('Changed alone');
      expect(countSubscribers(messages$[0])).toBe(1);
      expect(readRowsRenderedAgain().filter(([, count]) => count === 3)).toEqual([[1, 3]]);
    });

    it.runIf(typeof React.startTransition === 'function')(
      'updates the rows at once, together with every other reader, for writes made in a transition',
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
            changeEverySixthRow(messages$, 'Go');
          });
        });

        expect(container.querySelector('h2')?.textContent).toBe('Go');
        expect(readListTexts(container).filter((text) => text === 'Go')).toHaveLength(100);
      },
    );

    it('shows the changes under <StrictMode>', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <StrictMode>
          <ul>
            <Satellite.Each pod={messages$} keyExtractor={keyOf}>
              {(message$) => <li>{message$.text.get()}</li>}
            </Satellite.Each>
          </ul>
        </StrictMode>,
      );

      act(() => changeEverySixthRow(messages$, 'Changed'));
      act(() => changeEverySixthRow(messages$, 'Changed again'));

      expect(readListTexts(container).filter((text) => text === 'Changed again')).toHaveLength(100);
    });

    it('does not render a row whose item changed only in something it did not read', () => {
      interface Flight extends Message {
        seats: number;
      }
      const renderCounts = new Map<number, number>();
      const flights$ = pod<Flight[]>(createMessages().map((message) => ({ ...message, seats: 0 })));
      const { container } = render(
        <ul>
          <Satellite.Each pod={flights$} keyExtractor={keyOf}>
            {(flight$) => {
              const id = flight$.id.peek();
              renderCounts.set(id, (renderCounts.get(id) ?? 0) + 1);
              return <li>{flight$.text.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          for (let index = 0; index < LONG_LIST_LENGTH; index += 6) {
            flights$[index].text.set('Changed');
            flights$[index + 1].seats.set(180);
          }
        });
      });

      expect(readListTexts(container).filter((text) => text === 'Changed')).toHaveLength(100);
      expect(renderCounts.get(1)).toBe(2);
      expect(renderCounts.get(2)).toBe(1);
      expect(flights$[1].seats.peek()).toBe(180);
    });

    it('shows a later change to a row it left alone, and to one it built anew', () => {
      const { renderRow, readRowsRenderedAgain } = createCountingRow();
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {renderRow}
          </Satellite.Each>
        </ul>,
      );
      act(() => changeEverySixthRow(messages$, 'Changed'));

      act(() => {
        launchPods(() => {
          messages$[0].text.set('Built anew, changed again');
          messages$[1].text.set('Left alone, changed now');
        });
      });

      const texts = readListTexts(container);
      expect([texts[0], texts[1]]).toEqual([
        'Built anew, changed again',
        'Left alone, changed now',
      ]);
      expect(readRowsRenderedAgain().filter(([id]) => id <= 2)).toEqual([
        [1, 3],
        [2, 2],
      ]);
    });

    it('shows the changes in a list without a key function', () => {
      const { renderRow, readRowsRenderedAgain } = createCountingRow();
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>{renderRow}</Satellite.Each>
        </ul>,
      );

      act(() => changeEverySixthRow(messages$, 'Changed'));

      const texts = readListTexts(container);
      expect(texts.filter((text) => text === 'Changed')).toHaveLength(100);
      expect([texts[0], texts[1]]).toEqual(['Changed', 'Message 2']);
      expect(readRowsRenderedAgain()).toHaveLength(100);
    });

    it('shows the changes when the parent component renders in the same pass', () => {
      let setTitle: (title: string) => void = () => undefined;
      const { renderRow, readRowsRenderedAgain } = createCountingRow();
      const messages$ = pod(createMessages());
      function Board() {
        const [title, setTitleState] = React.useState('Departures');
        setTitle = setTitleState;
        return (
          <section>
            <h2>{title}</h2>
            <ul>
              <Satellite.Each pod={messages$} keyExtractor={keyOf}>
                {renderRow}
              </Satellite.Each>
            </ul>
          </section>
        );
      }
      const { container } = render(<Board />);

      act(() => {
        setTitle('Arrivals');
        changeEverySixthRow(messages$, 'Changed');
      });

      expect(container.querySelector('h2')?.textContent).toBe('Arrivals');
      expect(readListTexts(container).filter((text) => text === 'Changed')).toHaveLength(100);
      expect(readRowsRenderedAgain()).toHaveLength(100);
      expect(readRowsRenderedAgain().every(([, count]) => count === 2)).toBe(true);
    });
  });

  describe('when the list is swapped, shortened and replaced', () => {
    it('moves the two rows when two items change places, and renders only those two again', () => {
      const { renderRow, readRowsRenderedAgain } = createCountingRow();
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {renderRow}
          </Satellite.Each>
        </ul>,
      );
      const rowElementsBefore = Array.from(container.querySelectorAll('li'));

      act(() => {
        const swapped = messages$.peek().slice();
        [swapped[1], swapped[598]] = [swapped[598], swapped[1]];
        messages$.set(swapped);
      });

      const rowElementsAfter = Array.from(container.querySelectorAll('li'));
      expect(rowElementsAfter[1]).toBe(rowElementsBefore[598]);
      expect(rowElementsAfter[598]).toBe(rowElementsBefore[1]);
      expect(rowElementsAfter[300]).toBe(rowElementsBefore[300]);
      // The two rows that changed places are given the pod of their new position
      expect(readRowsRenderedAgain()).toEqual([
        [2, 2],
        [599, 2],
      ]);
    });

    it('keeps every row it can after a removal that follows a swap in the same launch', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      const rowElementsBefore = Array.from(container.querySelectorAll('li'));

      act(() => {
        launchPods(() => {
          const swapped = messages$.peek().slice();
          [swapped[1], swapped[598]] = [swapped[598], swapped[1]];
          messages$.set(swapped);
          messages$.remove((message) => message.id === 1);
        });
      });

      const rowElementsAfter = Array.from(container.querySelectorAll('li'));
      expect(rowElementsAfter).toHaveLength(LONG_LIST_LENGTH - 1);
      expect(rowElementsAfter[0]).toBe(rowElementsBefore[598]);
      expect(rowElementsAfter[299]).toBe(rowElementsBefore[300]);
      expect(rowElementsAfter[597]).toBe(rowElementsBefore[1]);
      expect(readListTexts(container).slice(0, 2)).toEqual(['Message 599', 'Message 3']);
    });

    it('keeps each row attached to its own item after a removal and a replacement in one launch', () => {
      const [first, second, third] = createMessages(3);
      const replacement: Message = { id: 9, text: 'Replacement' };
      const messages$ = pod([first, second, third]);
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          messages$.remove((message) => message === first);
          // `second` is back at the position it was rendered at, but its pod moved with
          // it to the first position and now holds the replacement
          messages$.set([replacement, second]);
        });
      });
      act(() => messages$[1].text.set('Second, changed'));

      expect(readListTexts(container)).toEqual(['Replacement', 'Second, changed']);
    });

    it('shows an item that was removed and put back at the same position in one launch', () => {
      const messages$ = pod(createMessages(3));
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          const [first, second, third] = messages$.peek();
          messages$.set([first, third]);
          messages$.set([first, second, third]);
        });
      });
      act(() => messages$[1].text.set('Back in place'));

      expect(readListTexts(container)).toEqual(['Message 1', 'Back in place', 'Message 3']);
    });

    it('shows the new items after a launch that first changes a row and then replaces every item', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          messages$[0].text.set('Changed, then replaced');
          messages$.set([
            { id: 9001, text: 'New first' },
            { id: 9002, text: 'New second' },
          ]);
        });
      });

      expect(readListTexts(container)).toEqual(['New first', 'New second']);
    });

    it('shows no row after a launch that first changes a row and then empties the list', () => {
      const messages$ = pod(createMessages());
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          messages$[0].text.set('Changed, then removed');
          messages$.set([]);
        });
      });

      expect(readListTexts(container)).toEqual([]);
    });

    it('shows the changed row and the added row after a launch that does both, without a key function', () => {
      const messages$ = pod(createMessages(3));
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          messages$[0].text.set('Changed first');
          messages$.push({ id: 4, text: 'Added last' });
        });
      });

      expect(readListTexts(container)).toEqual([
        'Changed first',
        'Message 2',
        'Message 3',
        'Added last',
      ]);
    });

    it('shows a row added after a change no row read, in the same launch', () => {
      const messages$ = pod(createMessages(3));
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={(message, index) => index}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          // No row reads an id, so this change alone asks for no render
          messages$[0].id.set(100);
          messages$.push({ id: 4, text: 'Added last' });
        });
      });

      expect(readListTexts(container)).toEqual([
        'Message 1',
        'Message 2',
        'Message 3',
        'Added last',
      ]);
    });

    it('shows a row added after a change no row read, in the same launch, without a key function', () => {
      const messages$ = pod(createMessages(3));
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          messages$[0].id.set(100);
          messages$.push({ id: 4, text: 'Added last' });
        });
      });

      expect(readListTexts(container)).toEqual([
        'Message 1',
        'Message 2',
        'Message 3',
        'Added last',
      ]);
    });

    it('shows the rows of the list after a launch that reorders it, removes a row and adds another, without a key function', () => {
      // The launch ends with as many rows as it began with, and with other rows
      const messages$ = pod(createMessages(2));
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          messages$.set(messages$.peek().slice().reverse());
          messages$.remove((message) => message.id === 1);
          messages$.set([{ id: 3, text: 'Added first' }, ...messages$.peek()]);
        });
      });

      expect(readListTexts(container)).toEqual(['Added first', 'Message 2']);
    });

    it('shows the rows of the list after a launch that changes a row, removes one and appends another, without a key function', () => {
      const messages$ = pod(createMessages(3));
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          messages$[2].text.set('Changed');
          messages$.remove((message) => message.id === 1);
          messages$.push({ id: 4, text: 'Added last' });
        });
      });

      expect(readListTexts(container)).toEqual(['Message 2', 'Changed', 'Added last']);
    });

    it('shows a row changed after the list was replaced earlier in the same launch', () => {
      const messages$ = pod(createMessages(3));
      const { container } = render(
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>,
      );

      act(() => {
        launchPods(() => {
          messages$.set(createMessages(2));
          messages$[1].text.set('Changed after the replacement');
        });
      });

      expect(readListTexts(container)).toEqual(['Message 1', 'Changed after the replacement']);
    });
  });
});

/**
 * How much work React is given. These count commits, which nothing on screen shows,
 * because the two ways of updating rows differ only in that: a second commit for a
 * few rows of a long list, none where building the rows anew is less work.
 */
describe.runIf(React.Profiler !== undefined)('<Satellite.Each>: the commits it takes', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  /** Renders a list of `count` rows and returns a function that says how many commits `work` took. */
  function renderCountingCommits(messages$: Pod<Message[]>) {
    let commitCount = 0;
    const view = render(
      <React.Profiler
        id="list"
        onRender={() => {
          commitCount += 1;
        }}
      >
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>
      </React.Profiler>,
    );
    function countCommits(work: () => void): number {
      const commitCountBefore = commitCount;
      act(work);
      return commitCount - commitCountBefore;
    }
    return { container: view.container, countCommits };
  }

  it('tells one row of a long list to render: one commit on React 19, two on older versions', () => {
    const messages$ = pod(createMessages());
    const { countCommits } = renderCountingCommits(messages$);

    const commits = countCommits(() => messages$[299].text.set('Engines nominal'));

    // React 19 renders the row's request with the list's (see `RowList.run`); older
    // versions are told from `<RowWaker>`'s commit, in a second pass
    expect(commits).toBe(typeof (React as { use?: unknown }).use === 'function' ? 1 : 2);
  });

  it('builds a hundred changed rows of a long list anew: one commit', () => {
    const messages$ = pod(createMessages());
    const { container, countCommits } = renderCountingCommits(messages$);

    const commits = countCommits(() => {
      launchPods(() => {
        for (let index = 0; index < LONG_LIST_LENGTH; index += 6) {
          messages$[index].text.set('Changed');
        }
      });
    });

    expect(commits).toBe(1);
    expect(readListTexts(container).filter((text) => text === 'Changed')).toHaveLength(100);
  });

  it('builds the changed row of a short list anew: one commit', () => {
    const messages$ = pod(createMessages(3));
    const { container, countCommits } = renderCountingCommits(messages$);

    const commits = countCommits(() => messages$[1].text.set('Engines nominal'));

    expect(commits).toBe(1);
    expect(readListTexts(container)).toEqual(['Message 1', 'Engines nominal', 'Message 3']);
  });

  it('takes the rows of an emptied list away first, and then the group they were in: two commits', () => {
    const messages$ = pod(createMessages(3));
    const { container, countCommits } = renderCountingCommits(messages$);

    const commits = countCommits(() => messages$.set([]));

    expect(commits).toBe(2);
    expect(readListTexts(container)).toEqual([]);
  });

  it('does not render a second time when an empty list is given another empty list', () => {
    const messages$ = pod<Message[]>([]);
    const { countCommits } = renderCountingCommits(messages$);

    const commits = countCommits(() => messages$.set([]));

    expect(commits).toBeLessThanOrEqual(1);
  });

  it('adds rows in one commit', () => {
    const messages$ = pod(createMessages(3));
    const { container, countCommits } = renderCountingCommits(messages$);

    const commits = countCommits(() => messages$.push({ id: 4, text: 'Orbit' }));

    expect(commits).toBe(1);
    expect(readListTexts(container)).toHaveLength(4);
  });
});

describe('<Satellite.Each> when its list is emptied', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it('shows no row, and lets go of every item', () => {
    const messages$ = pod(createMessages(3));
    const firstMessage$ = messages$[0];
    const { container } = render(
      <ul>
        <Satellite.Each pod={messages$} keyExtractor={keyOf}>
          {(message$) => <li>{message$.text.get()}</li>}
        </Satellite.Each>
      </ul>,
    );

    act(() => messages$.set([]));

    expect(readListTexts(container)).toEqual([]);
    expect(countSubscribers(firstMessage$)).toBe(0);
    expect(countSubscribers(messages$)).toBe(1);
  });

  it('shows new rows when the list is filled again', () => {
    const messages$ = pod(createMessages(3));
    const { container } = render(
      <ul>
        <Satellite.Each pod={messages$} keyExtractor={keyOf}>
          {(message$) => <li>{message$.text.get()}</li>}
        </Satellite.Each>
      </ul>,
    );

    act(() => messages$.set([]));
    act(() => messages$.set([{ id: 7, text: 'Second stage' }]));
    act(() => messages$[0].text.set('Second stage ignition'));

    expect(readListTexts(container)).toEqual(['Second stage ignition']);
  });

  it('shows the new rows when the list is filled again while the emptied list is being committed', () => {
    const messages$ = pod(createMessages(3));
    function Refill() {
      const isEmpty = usePodValue(() => messages$.get().length === 0);
      React.useLayoutEffect(() => {
        if (isEmpty) {
          messages$.set([{ id: 7, text: 'Second stage' }]);
        }
      });
      return null;
    }
    const { container } = render(
      <div>
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>
        <Refill />
      </div>,
    );

    act(() => messages$.set([]));

    expect(readListTexts(container)).toEqual(['Second stage']);
  });

  it('renders nothing for a list that was empty from the start, and rows once it has items', () => {
    const messages$ = pod<Message[]>([]);
    const { container } = render(
      <ul>
        <Satellite.Each pod={messages$} keyExtractor={keyOf}>
          {(message$) => <li>{message$.text.get()}</li>}
        </Satellite.Each>
      </ul>,
    );

    act(() => messages$.set([]));
    act(() => messages$.push({ id: 1, text: 'Liftoff' }));

    expect(readListTexts(container)).toEqual(['Liftoff']);
  });

  it('shows no row under <StrictMode>, and rows again afterwards', () => {
    const messages$ = pod(createMessages(3));
    const { container } = render(
      <StrictMode>
        <ul>
          <Satellite.Each pod={messages$} keyExtractor={keyOf}>
            {(message$) => <li>{message$.text.get()}</li>}
          </Satellite.Each>
        </ul>
      </StrictMode>,
    );

    act(() => messages$.set([]));
    const textsWhenEmpty = readListTexts(container);
    act(() => messages$.set(createMessages(2)));

    expect(textsWhenEmpty).toEqual([]);
    expect(readListTexts(container)).toEqual(['Message 1', 'Message 2']);
  });

  it('keeps the other content of the parent element in place', () => {
    const messages$ = pod(createMessages(2));
    const { container } = render(
      <ul>
        <li>Header</li>
        <Satellite.Each pod={messages$} keyExtractor={keyOf}>
          {(message$) => <li>{message$.text.get()}</li>}
        </Satellite.Each>
        <li>Footer</li>
      </ul>,
    );

    act(() => messages$.set([]));
    const textsWhenEmpty = readListTexts(container);
    act(() => messages$.set(createMessages(1)));

    expect(textsWhenEmpty).toEqual(['Header', 'Footer']);
    expect(readListTexts(container)).toEqual(['Header', 'Message 1', 'Footer']);
  });
});
