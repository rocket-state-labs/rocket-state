import React, { StrictMode, useCallback, useEffect, useLayoutEffect } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import {
  pod,
  launchPods,
  restorePods,
  type InstrumentationEvent,
  type Pod,
  type PodSource,
  type ReadonlyPod,
} from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import { usePodValue } from '../src/react';
import {
  act,
  cleanup,
  countSubscribers,
  ErrorBoundary,
  render,
  silenceErrorReports,
} from './helpers/reactHarness';

describe('usePodValue()', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
  });

  describe('with a pod as the source', () => {
    it('renders the current value of the pod', () => {
      const count$ = pod(7);
      function CountLabel() {
        return <span>{usePodValue(count$)}</span>;
      }

      const { container } = render(<CountLabel />);

      expect(container.innerHTML).toBe('<span>7</span>');
    });

    it('re-renders with the new value when the pod changes', () => {
      const count$ = pod(0);
      function CountLabel() {
        return <span>{usePodValue(count$)}</span>;
      }
      const { container } = render(<CountLabel />);

      act(() => count$.set(1));

      expect(container.textContent).toBe('1');
    });

    it('does not re-render when the pod is set to an Object.is-equal value', () => {
      const renderCounts = { countLabel: 0 };
      const count$ = pod(0);
      function CountLabel() {
        renderCounts.countLabel += 1;
        return <span>{usePodValue(count$)}</span>;
      }
      render(<CountLabel />);
      const rendersAfterMount = renderCounts.countLabel;

      act(() => count$.set(0));

      expect(renderCounts.countLabel).toBe(rendersAfterMount);
    });

    it('does not re-render a child pod reader when a sibling key changes', () => {
      const renderCounts = { themeLabel: 0 };
      const appState$ = pod({ selected: 1, theme: 'dark', count: 0 });
      function ThemeLabel() {
        renderCounts.themeLabel += 1;
        return <span>{usePodValue(appState$.theme)}</span>;
      }
      const { container } = render(<ThemeLabel />);
      const rendersAfterMount = renderCounts.themeLabel;

      act(() => appState$.count.set(5));
      expect(renderCounts.themeLabel).toBe(rendersAfterMount);

      act(() => appState$.theme.set('light'));
      expect(renderCounts.themeLabel).toBe(rendersAfterMount + 1);
      expect(container.textContent).toBe('light');
    });

    it('returns a new object reference after a descendant changes, and re-renders', () => {
      const renderedUsers: Array<{ profile: { name: string } }> = [];
      const user$ = pod({ profile: { name: 'Ada' } });
      function UserCard() {
        const user = usePodValue(user$);
        renderedUsers.push(user);
        return <span>{user.profile.name}</span>;
      }
      const { container } = render(<UserCard />);
      const userBeforeChange = renderedUsers[renderedUsers.length - 1];

      act(() => user$.profile.name.set('Grace'));

      const userAfterChange = renderedUsers[renderedUsers.length - 1];
      expect(container.textContent).toBe('Grace');
      expect(userAfterChange).not.toBe(userBeforeChange);
      // Copy-on-write: the snapshot rendered earlier is left untouched
      expect(userBeforeChange.profile.name).toBe('Ada');
    });

    it('accepts a computed pod as the source', () => {
      const firstName$ = pod('Ada');
      const lastName$ = pod('Lovelace');
      const fullName$ = pod(() => `${firstName$.get()} ${lastName$.get()}`);
      function FullNameLabel() {
        return <span>{usePodValue(fullName$)}</span>;
      }
      const { container } = render(<FullNameLabel />);
      expect(container.textContent).toBe('Ada Lovelace');

      act(() => firstName$.set('Grace'));

      expect(container.textContent).toBe('Grace Lovelace');
    });
  });

  describe('with a selector function', () => {
    it('re-renders only when the selector result changes', () => {
      const renderCounts = { item: 0 };
      const appState$ = pod({ selected: 1 });
      function Item({ id }: { id: number }) {
        renderCounts.item += 1;
        const isSelected = usePodValue(() => id === appState$.selected.get());
        return <span>{isSelected ? 'selected' : 'idle'}</span>;
      }
      const { container } = render(<Item id={3} />);
      const rendersAfterMount = renderCounts.item;

      // The selection moves between two other items: the result stays `false`
      act(() => appState$.selected.set(2));
      act(() => appState$.selected.set(1));
      expect(renderCounts.item).toBe(rendersAfterMount);

      act(() => appState$.selected.set(3));
      expect(renderCounts.item).toBe(rendersAfterMount + 1);
      expect(container.textContent).toBe('selected');
    });

    it('does not subscribe to pods read with .peek()', () => {
      const renderCounts = { summary: 0 };
      const appState$ = pod({ theme: 'dark', count: 0 });
      function Summary() {
        renderCounts.summary += 1;
        const summary = usePodValue(() => `${appState$.theme.get()} ${appState$.count.peek()}`);
        return <span>{summary}</span>;
      }
      const { container } = render(<Summary />);
      const rendersAfterMount = renderCounts.summary;

      act(() => appState$.count.set(5));
      expect(renderCounts.summary).toBe(rendersAfterMount);
      expect(countSubscribers(appState$.count)).toBe(0);

      // A tracked change re-renders and picks up the latest peeked value too
      act(() => appState$.theme.set('light'));
      expect(container.textContent).toBe('light 5');
    });

    it('drops dependencies the selector no longer reads', () => {
      const renderCounts = { details: 0 };
      const showDetails$ = pod(true);
      const details$ = pod('first draft');
      function Details() {
        renderCounts.details += 1;
        const text = usePodValue(() => (showDetails$.get() ? details$.get() : 'hidden'));
        return <span>{text}</span>;
      }
      const { container } = render(<Details />);
      expect(countSubscribers(details$)).toBe(1);

      act(() => showDetails$.set(false));
      expect(container.textContent).toBe('hidden');
      expect(countSubscribers(details$)).toBe(0);
      const rendersWhileHidden = renderCounts.details;

      act(() => details$.set('second draft'));
      expect(renderCounts.details).toBe(rendersWhileHidden);
    });

    it('re-evaluates a selector that closes over a prop when the parent passes a new prop', () => {
      const appState$ = pod({ selected: 2 });
      function Item({ id }: { id: number }) {
        const isSelected = usePodValue(() => id === appState$.selected.get());
        return <span>{isSelected ? 'selected' : 'idle'}</span>;
      }
      const { container, rerender } = render(<Item id={1} />);
      expect(container.textContent).toBe('idle');

      rerender(<Item id={2} />);

      expect(container.textContent).toBe('selected');
    });

    it('does not loop when an inline selector returns a new object on every call', () => {
      const renderCounts = { themeBadge: 0 };
      const appState$ = pod({ theme: 'dark' });
      function ThemeBadge() {
        renderCounts.themeBadge += 1;
        const badge = usePodValue(() => ({ theme: appState$.theme.get() }));
        return <span>{badge.theme}</span>;
      }
      const { container } = render(<ThemeBadge />);
      const rendersAfterMount = renderCounts.themeBadge;

      act(() => {});
      expect(renderCounts.themeBadge).toBe(rendersAfterMount);

      act(() => appState$.theme.set('light'));
      expect(container.textContent).toBe('light');
      expect(renderCounts.themeBadge).toBe(rendersAfterMount + 1);
    });
  });

  describe('equality', () => {
    interface Selection {
      theme: string;
      countIsEven: boolean;
    }
    const isSameSelection = (next: Selection, previous: Selection) =>
      next.theme === previous.theme && next.countIsEven === previous.countIsEven;

    it('keeps the previous reference and skips the re-render when an equality function says equal', () => {
      const renderedSelections: Selection[] = [];
      const appState$ = pod({ theme: 'dark', count: 0 });
      function Badge() {
        const selection = usePodValue(
          () => ({ theme: appState$.theme.get(), countIsEven: appState$.count.get() % 2 === 0 }),
          isSameSelection,
        );
        renderedSelections.push(selection);
        return <span>{selection.countIsEven ? 'even' : 'odd'}</span>;
      }
      const { container } = render(<Badge />);
      const rendersAfterMount = renderedSelections.length;
      const selectionAfterMount = renderedSelections[rendersAfterMount - 1];

      act(() => appState$.count.set(2));
      expect(renderedSelections.length).toBe(rendersAfterMount);

      act(() => appState$.count.set(3));
      expect(container.textContent).toBe('odd');
      expect(renderedSelections[renderedSelections.length - 1]).not.toBe(selectionAfterMount);
    });

    it('treats { isEqual } in the options object the same way', () => {
      const renderedSelections: Selection[] = [];
      const appState$ = pod({ theme: 'dark', count: 0 });
      function Badge() {
        const selection = usePodValue(
          () => ({ theme: appState$.theme.get(), countIsEven: appState$.count.get() % 2 === 0 }),
          { isEqual: isSameSelection },
        );
        renderedSelections.push(selection);
        return <span>{selection.theme}</span>;
      }
      const { container } = render(<Badge />);
      const rendersAfterMount = renderedSelections.length;

      act(() => appState$.count.set(4));
      expect(renderedSelections.length).toBe(rendersAfterMount);

      act(() => appState$.theme.set('light'));
      expect(container.textContent).toBe('light');
    });

    it('keeps the previous reference across re-renders caused by something else', () => {
      const renderedSelections: Selection[] = [];
      const appState$ = pod({ theme: 'dark', count: 0 });
      function Badge({ caption }: { caption: string }) {
        const selection = usePodValue(
          () => ({ theme: appState$.theme.get(), countIsEven: appState$.count.get() % 2 === 0 }),
          isSameSelection,
        );
        renderedSelections.push(selection);
        return <span>{caption}</span>;
      }
      const { rerender } = render(<Badge caption="first" />);
      const selectionAfterMount = renderedSelections[renderedSelections.length - 1];

      rerender(<Badge caption="second" />);

      expect(renderedSelections[renderedSelections.length - 1]).toBe(selectionAfterMount);
    });
  });

  describe('instrumentation', () => {
    it('reports a labelled hook as a usePodValue event when its value changes', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const appState$ = pod({ theme: 'dark' }, { identify: 'App' });
      function ThemeLabel() {
        return <span>{usePodValue(appState$.theme, { identify: 'Theme label' })}</span>;
      }
      render(<ThemeLabel />);
      expect(events).toEqual([]);

      act(() => appState$.theme.set('light'));

      expect(events).toEqual([
        { source: 'pod', identify: 'App', value: { theme: 'light' } },
        {
          source: 'usePodValue',
          identify: 'Theme label',
          value: 'light',
          triggeredBy: ['App.theme'],
        },
      ]);
    });

    it('reports nothing for an unlabelled hook', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const appState$ = pod({ theme: 'dark' });
      function ThemeLabel() {
        return <span>{usePodValue(appState$.theme)}</span>;
      }
      const { container } = render(<ThemeLabel />);

      act(() => appState$.theme.set('light'));

      expect(container.textContent).toBe('light');
      expect(events).toEqual([]);
    });
  });

  describe('selector evaluation on re-render', () => {
    it('does not re-run a stable selector when the parent re-renders', () => {
      const selectorCalls = { count: 0 };
      const appState$ = pod({ theme: 'dark' });
      const selectTheme = () => {
        selectorCalls.count += 1;
        return appState$.theme.get();
      };
      function ThemeLabel({ caption }: { caption: string }) {
        return (
          <span>
            {caption} {usePodValue(selectTheme)}
          </span>
        );
      }
      const { container, rerender } = render(<ThemeLabel caption="Theme:" />);
      const callsAfterMount = selectorCalls.count;

      rerender(<ThemeLabel caption="Colour scheme:" />);

      expect(container.textContent).toBe('Colour scheme: dark');
      expect(selectorCalls.count).toBe(callsAfterMount);
    });

    it('re-runs a useCallback selector only when its dependencies change', () => {
      const selectorCalls = { count: 0 };
      const appState$ = pod({ selected: 2 });
      function Item({ id, caption }: { id: number; caption: string }) {
        const selectIsSelected = useCallback(() => {
          selectorCalls.count += 1;
          return id === appState$.selected.get();
        }, [id]);
        const isSelected = usePodValue(selectIsSelected);
        return (
          <span>
            {caption} {isSelected ? 'selected' : 'idle'}
          </span>
        );
      }
      const { container, rerender } = render(<Item id={1} caption="Item" />);
      const callsAfterMount = selectorCalls.count;

      rerender(<Item id={1} caption="Row" />);
      expect(selectorCalls.count).toBe(callsAfterMount);

      rerender(<Item id={2} caption="Row" />);
      expect(selectorCalls.count).toBe(callsAfterMount + 1);
      expect(container.textContent).toBe('Row selected');
    });

    it('re-runs an inline selector once on every re-render', () => {
      const selectorCalls = { count: 0 };
      const appState$ = pod({ theme: 'dark' });
      function ThemeLabel({ caption }: { caption: string }) {
        // Compiled by the React Compiler, this selector would be one function for
        // every render (the stable-selector case above), so this test opts out
        'use no memo';
        const theme = usePodValue(() => {
          selectorCalls.count += 1;
          return appState$.theme.get();
        });
        return (
          <span>
            {caption} {theme}
          </span>
        );
      }
      const { rerender } = render(<ThemeLabel caption="Theme:" />);
      const callsAfterMount = selectorCalls.count;

      rerender(<ThemeLabel caption="Colour scheme:" />);

      expect(selectorCalls.count).toBe(callsAfterMount + 1);
    });
  });

  describe('with a source that is not a plain pod', () => {
    it('reacts through the tracked .get() of an object that is not a pod', () => {
      const count$ = pod(2);
      const doubledCount = { get: () => count$.get() * 2 } as unknown as PodSource<number>;
      function DoubledLabel() {
        return <span>{usePodValue(doubledCount)}</span>;
      }
      const { container, unmount } = render(<DoubledLabel />);
      expect(container.textContent).toBe('4');

      act(() => count$.set(5));
      expect(container.textContent).toBe('10');

      unmount();
      expect(countSubscribers(count$)).toBe(0);
    });

    it('reads a reducer-style object built with Object.create(pod$.readonly())', () => {
      interface CounterState {
        count: number;
      }
      const counterState$ = pod<CounterState>({ count: 0 });
      const counter$: ReadonlyPod<CounterState> & { increment(): void } = Object.create(
        counterState$.readonly(),
        {
          increment: {
            value: () => counterState$.count.set((count) => count + 1),
          },
        },
      );
      function CounterLabel() {
        return <span>{usePodValue(counter$).count}</span>;
      }
      const { container, unmount } = render(<CounterLabel />);
      expect(container.textContent).toBe('0');

      act(() => counter$.increment());
      expect(container.textContent).toBe('1');

      unmount();
      expect(countSubscribers(counterState$)).toBe(0);
    });
  });

  describe('switching the source', () => {
    it('renders the new pod and stops reacting to the old one', () => {
      const renderCounts = { label: 0 };
      const morningGreeting$ = pod('Good morning');
      const eveningGreeting$ = pod('Good evening');
      function GreetingLabel({ greeting$ }: { greeting$: Pod<string> }) {
        renderCounts.label += 1;
        return <span>{usePodValue(greeting$)}</span>;
      }
      const { container, rerender } = render(<GreetingLabel greeting$={morningGreeting$} />);

      rerender(<GreetingLabel greeting$={eveningGreeting$} />);
      expect(container.textContent).toBe('Good evening');
      expect(countSubscribers(morningGreeting$)).toBe(0);
      const rendersAfterSwitch = renderCounts.label;

      act(() => morningGreeting$.set('Hello'));
      expect(renderCounts.label).toBe(rendersAfterSwitch);

      act(() => eveningGreeting$.set('Good night'));
      expect(container.textContent).toBe('Good night');
    });
  });

  describe('reading a list item by position', () => {
    it('shows the new first item after an insertion at the front when the selector reads list$[0]', () => {
      const messages$ = pod([{ id: 1, text: 'Liftoff' }]);
      function FirstMessage() {
        return <span>{usePodValue(() => messages$[0].get()?.text)}</span>;
      }
      const { container } = render(<FirstMessage />);
      expect(container.textContent).toBe('Liftoff');

      act(() => messages$.set([{ id: 0, text: 'Countdown' }, ...messages$.peek()]));

      expect(container.textContent).toBe('Countdown');
    });
  });

  describe('batching and timing', () => {
    it('re-renders once for several .set() calls inside one launchPods()', () => {
      const renderCounts = { fullName: 0 };
      const firstName$ = pod('Ada');
      const lastName$ = pod('Lovelace');
      function FullName() {
        renderCounts.fullName += 1;
        return <span>{usePodValue(() => `${firstName$.get()} ${lastName$.get()}`)}</span>;
      }
      const { container } = render(<FullName />);
      const rendersAfterMount = renderCounts.fullName;

      act(() => {
        launchPods(() => {
          firstName$.set('Grace');
          lastName$.set('Hopper');
        });
      });

      expect(container.textContent).toBe('Grace Hopper');
      expect(renderCounts.fullName).toBe(rendersAfterMount + 1);
    });

    it('does not miss an update made in a child effect before the hook subscribed', () => {
      const status$ = pod('idle');
      function StartOnMount() {
        // Child effects run before the parent's, so the parent has not subscribed yet
        useEffect(() => {
          status$.set('launched');
        }, []);
        return null;
      }
      function StatusLabel() {
        return (
          <span>
            {usePodValue(status$)}
            <StartOnMount />
          </span>
        );
      }

      const { container } = render(<StatusLabel />);

      expect(container.textContent).toBe('launched');
    });

    it('does not miss an update made in a child layout effect before the hook subscribed', () => {
      const status$ = pod('idle');
      function StartOnLayout() {
        useLayoutEffect(() => {
          status$.set('launched');
        }, []);
        return null;
      }
      function StatusLabel() {
        return (
          <span>
            {usePodValue(() => status$.get().toUpperCase())}
            <StartOnLayout />
          </span>
        );
      }

      const { container } = render(<StatusLabel />);

      expect(container.textContent).toBe('LAUNCHED');
    });

    it('does not re-render when a change is reverted before the launch closes', () => {
      const renderCounts = { countLabel: 0 };
      const count$ = pod(0);
      function CountLabel() {
        renderCounts.countLabel += 1;
        return <span>{usePodValue(count$)}</span>;
      }
      const { container } = render(<CountLabel />);
      const rendersAfterMount = renderCounts.countLabel;

      act(() => {
        launchPods(() => {
          count$.set(1);
          count$.set(0);
        });
      });

      expect(renderCounts.countLabel).toBe(rendersAfterMount);
      expect(container.textContent).toBe('0');
    });
  });

  describe('when a selector throws while React is not rendering', () => {
    interface CrewMember {
      id: number;
      name: string;
    }

    function createCrew(): CrewMember[] {
      return [
        { id: 1, name: 'Ada' },
        { id: 2, name: 'Grace' },
        { id: 3, name: 'Margaret' },
      ];
    }

    /** Each row's selector throws once its member is gone: `undefined.name`. */
    function CrewRow({ member$ }: { member$: Pod<CrewMember> }) {
      return <li>{usePodValue(() => member$.get().name)}</li>;
    }

    function CrewList({ crew$ }: { crew$: Pod<CrewMember[]> }) {
      const crew = usePodValue(crew$);
      return (
        <ul>
          {crew.map((member, index) => (
            <CrewRow key={member.id} member$={crew$[index]} />
          ))}
        </ul>
      );
    }

    function readRowTexts(container: HTMLElement): Array<string | null> {
      return Array.from(container.querySelectorAll('li')).map((row) => row.textContent);
    }

    it('lets the parent unmount a row whose member was removed, without throwing', () => {
      const crew$ = pod(createCrew());
      const { container } = render(<CrewList crew$={crew$} />);

      act(() => {
        crew$.remove((member) => member.id === 2);
      });

      expect(readRowTexts(container)).toEqual(['Ada', 'Margaret']);
    });

    it('lets the parent unmount every row of a cleared list, without throwing', () => {
      const crew$ = pod(createCrew());
      const { container } = render(<CrewList crew$={crew$} />);

      act(() => crew$.set([]));

      expect(container.innerHTML).toBe('<ul></ul>');
    });

    it('surfaces the error of an inline selector in a still-mounted component to an error boundary', () => {
      const member$ = pod<CrewMember | undefined>({ id: 1, name: 'Ada' });
      function MemberName() {
        return <b>{usePodValue(() => (member$.get() as CrewMember).name)}</b>;
      }
      const { container } = render(
        <ErrorBoundary>
          <MemberName />
        </ErrorBoundary>,
      );

      silenceErrorReports(() => {
        act(() => {
          // The selector fails during the flush; only React's render may throw it
          expect(() => member$.set(undefined)).not.toThrow();
        });
      });

      expect(container.textContent).toMatch(/^Caught: /);
      expect(countSubscribers(member$)).toBe(0);
    });

    it('surfaces the error of a stable selector in a still-mounted component to an error boundary', () => {
      const member$ = pod<CrewMember | undefined>({ id: 1, name: 'Ada' });
      const selectMemberName = () => (member$.get() as CrewMember).name;
      function MemberName() {
        return <b>{usePodValue(selectMemberName)}</b>;
      }
      const { container } = render(
        <ErrorBoundary>
          <MemberName />
        </ErrorBoundary>,
      );

      silenceErrorReports(() => {
        act(() => {
          expect(() => member$.set(undefined)).not.toThrow();
        });
      });

      expect(container.textContent).toMatch(/^Caught: /);
      expect(countSubscribers(member$)).toBe(0);
    });

    it('renders the value again when the pod is fixed and the failed component is mounted anew', () => {
      const member$ = pod<CrewMember | undefined>({ id: 1, name: 'Ada' });
      const selectMemberName = () => (member$.get() as CrewMember).name;
      function MemberName() {
        return <b>{usePodValue(selectMemberName)}</b>;
      }
      const { container, rerender } = render(
        <ErrorBoundary key="first attempt">
          <MemberName />
        </ErrorBoundary>,
      );
      silenceErrorReports(() => act(() => member$.set(undefined)));
      expect(container.textContent).toMatch(/^Caught: /);

      act(() => member$.set({ id: 2, name: 'Grace' }));
      rerender(
        <ErrorBoundary key="second attempt">
          <MemberName />
        </ErrorBoundary>,
      );

      expect(container.innerHTML).toBe('<b>Grace</b>');
      act(() => member$.set({ id: 3, name: 'Margaret' }));
      expect(container.innerHTML).toBe('<b>Margaret</b>');
    });

    it('still updates a sibling component later in the same flush', () => {
      const crew$ = pod(createCrew());
      const missionLog$ = pod('All aboard');
      function MissionLog() {
        return <p>{usePodValue(() => missionLog$.get().toUpperCase())}</p>;
      }
      const { container } = render(
        <div>
          <CrewList crew$={crew$} />
          <MissionLog />
        </div>,
      );

      act(() => {
        launchPods(() => {
          crew$.remove((member) => member.id === 2);
          missionLog$.set('Grace left the crew');
        });
      });

      expect(readRowTexts(container)).toEqual(['Ada', 'Margaret']);
      expect(container.querySelector('p')?.textContent).toBe('GRACE LEFT THE CREW');
    });
  });

  describe('unmounting', () => {
    it('removes every subscription', () => {
      const appState$ = pod({ theme: 'dark', count: 0 });
      function Summary() {
        return (
          <span>{usePodValue(() => `${appState$.theme.get()} ${appState$.count.get()}`)}</span>
        );
      }
      const { unmount } = render(<Summary />);
      expect(countSubscribers(appState$.theme)).toBe(1);
      expect(countSubscribers(appState$.count)).toBe(1);

      unmount();

      expect(countSubscribers(appState$.theme)).toBe(0);
      expect(countSubscribers(appState$.count)).toBe(0);
    });

    it('releases a computed pod read by the selector, which releases its own dependencies', () => {
      const firstName$ = pod('Ada');
      const lastName$ = pod('Lovelace');
      const fullName$ = pod(() => `${firstName$.get()} ${lastName$.get()}`);
      function Shout() {
        return <span>{usePodValue(() => fullName$.get().toUpperCase())}</span>;
      }
      const { container, unmount } = render(<Shout />);
      expect(container.textContent).toBe('ADA LOVELACE');
      expect(countSubscribers(fullName$)).toBe(1);
      expect(countSubscribers(firstName$)).toBe(1);

      unmount();

      expect(countSubscribers(fullName$)).toBe(0);
      expect(countSubscribers(firstName$)).toBe(0);
      expect(countSubscribers(lastName$)).toBe(0);
    });

    it('ignores an update queued in a launch for a component that unmounts before the launch closes', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const count$ = pod(0);
      function CountLabel() {
        return <span>{usePodValue(count$, { identify: 'Count label' })}</span>;
      }
      const { container, unmount } = render(<CountLabel />);

      launchPods(() => {
        count$.set(1);
        unmount();
      });

      // A hook that was still evaluated would have reported the new value
      expect(events).toEqual([]);
      expect(container.innerHTML).toBe('');
      expect(countSubscribers(count$)).toBe(0);
    });
  });

  describe('inside <StrictMode>', () => {
    it('renders the current value and keeps updating', () => {
      const count$ = pod(0);
      function CountLabel() {
        return <span>{usePodValue(() => count$.get() * 10)}</span>;
      }
      const { container } = render(
        <StrictMode>
          <CountLabel />
        </StrictMode>,
      );
      expect(container.textContent).toBe('0');

      act(() => count$.set(4));

      expect(container.textContent).toBe('40');
    });

    it('leaves no subscriptions behind after unmount', () => {
      const firstName$ = pod('Ada');
      const fullName$ = pod(() => `${firstName$.get()} Lovelace`);
      function FullNameLabel() {
        return <span>{usePodValue(fullName$)}</span>;
      }
      const { container, unmount } = render(
        <StrictMode>
          <FullNameLabel />
        </StrictMode>,
      );
      act(() => firstName$.set('Grace'));
      expect(container.textContent).toBe('Grace Lovelace');
      expect(countSubscribers(fullName$)).toBe(1);

      unmount();

      expect(countSubscribers(fullName$)).toBe(0);
      expect(countSubscribers(firstName$)).toBe(0);
    });
  });
});
