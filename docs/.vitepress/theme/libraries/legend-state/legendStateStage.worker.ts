/**
 * The live stage of Legend-State's pages: a Legend-State 3 observable synced with a server,
 * the real `reportLegendObservable()` with its sync state, a second observable for the
 * session, and a session of its own (`runStage`). The server is a list kept in this worker
 * that answers after a moment, as a real one would: nothing leaves the worker. Every button
 * changes an observable, or the server; what the session sent and what an agent reads of it
 * are drawn by the page.
 *
 * Its code is the code the setup page shows: keep the two alike.
 */
import { batch, observable, syncState } from '@legendapp/state-v3';
import { synced } from '@legendapp/state-v3/sync';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';
import { runStage } from '../../hub/stage/runStage';

interface Todo {
  id: number;
  title: string;
  done: boolean;
}

/** What the server answers a load with, and how long it takes. */
const LOAD_MILLISECONDS = 500;
/** How long a save takes, so that its flags are seen to go up and come down. */
const SAVE_MILLISECONDS = 900;

/** The titles the buttons add, in turn. */
const NEW_TITLES = ['Pack the antenna', 'Seal the hatch', 'Charge the rover', 'Log the orbit'];
const TEAMMATE_TITLES = ['Check the seals', 'Fold the panels', 'Test the radio'];

const pause = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const copyOf = (todos: readonly Todo[]): Todo[] => todos.map((todo) => ({ ...todo }));

runStage({
  sessionName: 'Orbit Tasks',
  createApp(showView) {
    /** The server: what it holds, and whether it takes the next save. */
    const server = {
      todos: [{ id: 1, title: 'Check the fuel', done: false }] as Todo[],
      refusesNextSave: false,
    };
    let nextId = 2;
    let titlesAdded = 0;
    let teammateTitles = 0;

    const todos$ = observable(
      synced({
        initial: { items: [] as Todo[] },
        get: async () => {
          await pause(LOAD_MILLISECONDS);
          return { items: copyOf(server.todos) };
        },
        set: async ({ value }) => {
          await pause(SAVE_MILLISECONDS);
          if (server.refusesNextSave) {
            server.refusesNextSave = false;
            showView();
            throw new Error('503 Service Unavailable');
          }
          server.todos = copyOf(value.items);
          showView();
        },
      }),
    );
    const session$ = observable({ user: null as string | null, accessToken: null as string | null });

    const stopTodos = reportLegendObservable(todos$, {
      identify: 'Todos',
      syncState: syncState(todos$),
    });
    const stopSession = reportLegendObservable(session$, { identify: 'Session' });
    const stopShowingTodos = todos$.onChange(showView);
    const stopShowingSession = session$.onChange(showView);

    const actions: Record<string, () => unknown> = {
      add: () => {
        const title = NEW_TITLES[titlesAdded % NEW_TITLES.length];
        titlesAdded += 1;
        todos$.items.push({ id: nextId++, title, done: false });
      },
      tick: () => {
        if (todos$.items.peek().length > 0) {
          todos$.items[0].done.set((done) => !done);
        }
      },
      batch: () =>
        batch(() => {
          todos$.items.peek().forEach((_todo, index) => todos$.items[index].done.set(true));
        }),
      teammate: async () => {
        const title = TEAMMATE_TITLES[teammateTitles % TEAMMATE_TITLES.length];
        teammateTitles += 1;
        server.todos = [...server.todos, { id: nextId++, title, done: false }];
        showView();
        // A realtime update would do the same: load the server's list again
        await syncState(todos$).peek().sync();
      },
      refuse: () => {
        server.refusesNextSave = true;
        showView();
      },
      signIn: () =>
        batch(() => {
          session$.user.set('ada');
          session$.accessToken.set('tok_4f9c2e71');
        }),
    };

    return {
      controls: [
        { id: 'add', label: 'Add a todo', note: 'items.push()' },
        { id: 'tick', label: 'Tick the first', note: 'done.set()' },
        { id: 'batch', label: 'Tick them all', note: 'batch(): one report' },
        { id: 'teammate', label: 'A teammate adds one', note: 'on the server, then sync()' },
        { id: 'signIn', label: 'Sign in', note: 'session$, with a token' },
        { id: 'refuse', label: 'Refuse the next save', note: 'the server answers 503', tone: 'throws' },
      ],
      readView() {
        const todos = todos$.items.peek() ?? [];
        const shown = todos.map((todo) => `${todo.done ? '✓ ' : ''}${todo.title}`).join(', ');
        return [
          { name: 'Todos', value: todos.length === 0 ? 'loading' : shown },
          { name: 'The server has', value: `${server.todos.length} of them` },
          { name: 'Next save', value: server.refusesNextSave ? 'refused' : 'accepted' },
          { name: 'Signed in', value: session$.user.peek() ?? 'no' },
        ];
      },
      act(controlId) {
        return actions[controlId]?.();
      },
      stop() {
        stopShowingTodos();
        stopShowingSession();
        stopTodos();
        stopSession();
      },
    };
  },
});
