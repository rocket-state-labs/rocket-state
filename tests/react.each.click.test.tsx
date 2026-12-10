import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { launchPods, pod, restorePods, type Pod } from '../src';
import { Satellite, usePodValue } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

interface Message {
  id: number;
  text: string;
}

/** Long enough that a few changed rows are not built anew by the list's render. */
const LONG_LIST_LENGTH = 1000;

function createMessages(count: number = LONG_LIST_LENGTH): Message[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    text: `Message ${index + 1}`,
  }));
}

function readListTexts(container: HTMLElement): Array<string | null> {
  return Array.from(container.querySelectorAll('li')).map((item) => item.textContent);
}

/** React flushes the urgent lane of a click in a microtask: a few of them are enough. */
async function afterMicrotasks(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) {
    await new Promise<void>((resolve) => queueMicrotask(resolve));
  }
}

const keyOf = (message: Message) => message.id;

function mountList(messages$: Pod<Message[]>, onClick: () => void) {
  const renders = new Map<number, number>();
  function renderRow(message$: Pod<Message>) {
    const message = message$.get();
    renders.set(message.id, (renders.get(message.id) ?? 0) + 1);
    return <li>{message.text}</li>;
  }
  function Reader() {
    return <h2>{usePodValue(messages$[499].text)}</h2>;
  }
  const result = render(
    <div>
      <button onClick={onClick}>write</button>
      <Reader />
      <ul>
        <Satellite.Each pod={messages$} keyExtractor={keyOf}>
          {renderRow}
        </Satellite.Each>
      </ul>
    </div>,
  );
  renders.clear();
  const click = () => (result.container.querySelector('button') as HTMLButtonElement).click();
  return { ...result, renders, click };
}

describe('<Satellite.Each> written to in a click', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it('renders each changed row once, and no other row', () => {
    const messages$ = pod(createMessages());
    const { container, renders, click } = mountList(messages$, () => {
      launchPods(() => {
        for (let index = 0; index < LONG_LIST_LENGTH; index += 10) {
          messages$[index].text.set((text) => `${text} !!!`);
        }
      });
    });

    act(click);

    const texts = readListTexts(container);
    expect(texts[0]).toBe('Message 1 !!!');
    expect(texts[990]).toBe('Message 991 !!!');
    expect(texts[1]).toBe('Message 2');
    expect(renders.size).toBe(100);
    expect([...renders.values()].every((count) => count === 1)).toBe(true);
  });

  it('shows a changed row before the click task is over', async () => {
    const wasActEnvironment = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT;
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
    try {
      const messages$ = pod(createMessages());
      const { container, click } = mountList(messages$, () => {
        messages$[499].text.set('Liftoff');
      });

      click();
      await afterMicrotasks();

      expect(container.querySelector('h2')?.textContent).toBe('Liftoff');
      expect(readListTexts(container)[499]).toBe('Liftoff');
    } finally {
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
        wasActEnvironment;
    }
  });

  // React 16.8 and 17 have no transitions
  it.runIf(typeof React.startTransition === 'function')(
    'shows a row changed in a transition the click starts with every other reader',
    async () => {
      const wasActEnvironment = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
        .IS_REACT_ACT_ENVIRONMENT;
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
      try {
        const messages$ = pod(createMessages());
        const { container, click } = mountList(messages$, () => {
          React.startTransition(() => {
            messages$[499].text.set('Orbit');
          });
        });

        click();
        await afterMicrotasks();

        // The reader of the pod renders in the urgent lane (a store is never part of a
        // transition), and so does the row: neither waits for the transition
        expect(container.querySelector('h2')?.textContent).toBe('Orbit');
        expect(readListTexts(container)[499]).toBe('Orbit');
      } finally {
        (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
          wasActEnvironment;
      }
    },
  );

  it('renders a row whose item changed and the rows a removal moved, in one click', () => {
    const messages$ = pod(createMessages());
    const { container, renders, click } = mountList(messages$, () => {
      launchPods(() => {
        messages$[700].text.set('Changed');
        messages$.remove((message) => message.id === 3);
      });
    });

    act(click);

    const texts = readListTexts(container);
    expect(texts.length).toBe(LONG_LIST_LENGTH - 1);
    expect(texts[2]).toBe('Message 4');
    expect(texts[699]).toBe('Changed');
    expect(renders.get(701)).toBe(1);
  });
});
