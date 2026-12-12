// legend-app.tsx: the same todo app with Legend-State's own idioms, written once for both lines
// of the library: useSelector (version 2) or useValue (version 3) where a component needs the
// value, <Memo> for a value that only appears on screen, <For> for the list.
import { bump, initialTodos, Probe, type Scenario, type Todo } from './probe.tsx';

/**
 * What the app takes from a line of Legend-State. The two lines type their observables
 * differently, and the app is written once for both, so their observables are taken loosely here.
 */
// The observables of the two lines, as both are used below
type Observable = any;
export interface LegendApi {
  observable: (value: unknown) => Observable;
  computed: (compute: () => unknown) => Observable;
  batch: (work: () => void) => void;
  For: Observable;
  Memo: Observable;
  useRead: (source: Observable) => any;
}

export function makeScenario({
  observable,
  computed,
  batch,
  For,
  Memo,
  useRead,
}: LegendApi): Scenario {
  const app$ = observable({
    user: { name: 'Ada' },
    theme: 'dark',
    selected: 0,
    todos: initialTodos(),
  });
  const remaining$ = computed(() => app$.todos.get().filter((todo: Todo) => !todo.done).length);

  function Header() {
    bump('render:Header');
    return (
      <h1>
        Hello,{' '}
        <Probe id="Header.name">
          <Memo>{app$.user.name}</Memo>
        </Probe>
      </h1>
    );
  }

  function ThemeBadge() {
    bump('render:ThemeBadge');
    const theme = useRead(app$.theme);
    return <span> [{theme}] </span>;
  }

  function Remaining() {
    bump('render:Remaining');
    const remaining = useRead(remaining$);
    return <p>{remaining} left</p>;
  }

  function Row({ item$ }: { item$: Observable }) {
    const id = item$.id.peek();
    bump(`render:Row#${id}`);
    const done = useRead(item$.done);
    const isSelected = useRead(() => app$.selected.get() === item$.id.peek());
    return (
      <li className={isSelected ? 'selected' : ''}>
        <Probe id={`title#${id}`}>
          <Memo>{item$.title}</Memo>
        </Probe>
        {done ? ' (done)' : ''}
      </li>
    );
  }

  function List() {
    bump('render:List');
    return (
      <ul>
        <For each={app$.todos} item={Row} />
      </ul>
    );
  }

  function App() {
    bump('render:App');
    return (
      <main>
        <Probe id="Header">
          <Header />
        </Probe>
        <Probe id="Theme">
          <ThemeBadge />
        </Probe>
        <Probe id="List">
          <List />
        </Probe>
        <Probe id="Remaining">
          <Remaining />
        </Probe>
      </main>
    );
  }

  const indexOf = (id: number) => app$.todos.peek().findIndex((todo: Todo) => todo.id === id);

  return {
    App,
    rename: (name) => app$.user.name.set(name),
    toggleTheme: () => app$.theme.set((theme: string) => (theme === 'dark' ? 'light' : 'dark')),
    editTitle: (id, title) => app$.todos[indexOf(id)].title.set(title),
    toggleDone: (id) => app$.todos[indexOf(id)].done.set((done: boolean) => !done),
    select: (id) => app$.selected.set(id),
    push: (todo) => app$.todos.push(todo),
    remove: (id) => app$.todos.splice(indexOf(id), 1),
    threeWritesInOneBatch: () =>
      batch(() => {
        app$.user.name.set('Katherine');
        app$.theme.set('dark');
        app$.todos[indexOf(4)].title.set('Task four');
      }),
    swap: (firstId, secondId) =>
      app$.todos.set((todos: Todo[]) => {
        const next = [...todos];
        const first = todos.findIndex((todo) => todo.id === firstId);
        const second = todos.findIndex((todo) => todo.id === secondId);
        [next[first], next[second]] = [next[second], next[first]];
        return next;
      }),
  };
}
