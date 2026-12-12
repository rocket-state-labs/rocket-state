// rocket-app.tsx: the todo app with Rocket State's own idioms: usePodValue for what a component's
// logic needs, <Satellite> for a value that only appears on screen, <Satellite.Each> for the list.
import { launchPods, pod, type Pod } from 'rocket-state';
import { Satellite, usePodValue } from 'rocket-state/react';
import { bump, initialTodos, Probe, type Scenario, type Todo } from './probe.tsx';

const app$ = pod({ user: { name: 'Ada' }, theme: 'dark', selected: 0, todos: initialTodos() });
const remaining$ = pod(() => app$.todos.get().filter((todo) => !todo.done).length);

function Header() {
  bump('render:Header');
  return (
    <h1>
      Hello,{' '}
      <Probe id="Header.name">
        <Satellite>{app$.user.name}</Satellite>
      </Probe>
    </h1>
  );
}

function ThemeBadge() {
  bump('render:ThemeBadge');
  const theme = usePodValue(app$.theme);
  return <span> [{theme}] </span>;
}

function Remaining() {
  bump('render:Remaining');
  const remaining = usePodValue(remaining$);
  return <p>{remaining} left</p>;
}

// #region row
function Row({ todo$ }: { todo$: Pod<Todo> }) {
  const id = todo$.id.peek();
  bump(`render:Row#${id}`); // counts this component's body running
  const done = usePodValue(todo$.done);
  const isSelected = usePodValue(() => app$.selected.get() === todo$.id.get());
  return (
    <li className={isSelected ? 'selected' : ''}>
      <Probe id={`title#${id}`}>
        <Satellite>{todo$.title}</Satellite>
      </Probe>
      {done ? ' (done)' : ''}
    </li>
  );
}
// #endregion row

function List() {
  bump('render:List');
  return (
    <ul>
      <Satellite.Each pod={app$.todos} keyExtractor={(todo) => todo.id}>
        {(todo$) => <Row todo$={todo$} />}
      </Satellite.Each>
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

const indexOf = (id: number) => app$.todos.peek().findIndex((todo) => todo.id === id);

export const scenario: Scenario = {
  App,
  rename: (name) => app$.user.name.set(name),
  toggleTheme: () => app$.theme.set((theme) => (theme === 'dark' ? 'light' : 'dark')),
  editTitle: (id, title) => app$.todos[indexOf(id)].title.set(title),
  toggleDone: (id) => app$.todos[indexOf(id)].done.set((done) => !done),
  select: (id) => app$.selected.set(id),
  push: (todo) => app$.todos.push(todo),
  remove: (id) => app$.todos.remove((todo) => todo.id === id),
  threeWritesInOneBatch: () =>
    launchPods(() => {
      app$.user.name.set('Katherine');
      app$.theme.set('dark');
      app$.todos[indexOf(4)].title.set('Task four');
    }),
  swap: (firstId, secondId) =>
    app$.todos.set((todos) => {
      const next = [...todos];
      const first = indexOf(firstId);
      const second = indexOf(secondId);
      [next[first], next[second]] = [next[second], next[first]];
      return next;
    }),
};
