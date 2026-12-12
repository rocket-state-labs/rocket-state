// Approaches 4 and 5: a Zustand store. 4 gives every component a narrow selector; 5 has the list read the whole array.
import { memo } from 'react';
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import {
  controls,
  initialTodos,
  probe,
  Measured,
  Shell,
  type Approach,
  type Todo,
} from './shared.tsx';

interface State {
  todos: Todo[];
  theme: string;
  toggle(id: number): void;
  rename(id: number, title: string): void;
  setTheme(theme: string): void;
  finishAll(): void;
}
const useStore = create<State>()((set) => ({
  todos: initialTodos(),
  theme: 'dark',
  toggle: (id) =>
    set((state) => ({
      todos: state.todos.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo)),
    })),
  rename: (id, title) =>
    set((state) => ({
      todos: state.todos.map((todo) => (todo.id === id ? { ...todo, title } : todo)),
    })),
  setTheme: (theme) => set({ theme }),
  finishAll: () =>
    set((state) => ({
      todos: state.todos.map((todo) => (todo.done ? todo : { ...todo, done: true })),
    })),
}));
const resetStore = () => {
  useStore.setState({ todos: initialTodos(), theme: 'dark' });
  Object.assign(controls, useStore.getState()); // harness: lets the script call the actions
};

function Header() {
  probe.count('Header');
  const openCount = useStore((state) => state.todos.filter((todo) => !todo.done).length);
  return <h1>{openCount} open</h1>;
}

function ThemeBadge() {
  probe.count('ThemeBadge');
  return <p>{useStore((state) => state.theme)}</p>;
}

// 4: narrow selectors. The list reads only the ids; each row reads its own todo.
function NarrowRow({ id }: { id: number }) {
  probe.count('Row');
  const todo = useStore((state) => state.todos.find((candidate) => candidate.id === id)!);
  const toggle = useStore((state) => state.toggle);
  return (
    <Measured id={`Row:${id}`}>
      <li>
        <input type="checkbox" checked={todo.done} onChange={() => toggle(id)} />
        <span>{todo.title}</span>
      </li>
    </Measured>
  );
}
function NarrowList() {
  probe.count('TodoList');
  const ids = useStore(useShallow((state) => state.todos.map((todo) => todo.id)));
  return (
    <ul>
      {ids.map((id) => (
        <NarrowRow key={id} id={id} />
      ))}
    </ul>
  );
}

// 5: the list reads the whole array and hands each memoized row its todo.
const PropRow = memo(function PropRow({
  todo,
  toggle,
}: {
  todo: Todo;
  toggle: (id: number) => void;
}) {
  probe.count('Row');
  return (
    <Measured id={`Row:${todo.id}`}>
      <li>
        <input type="checkbox" checked={todo.done} onChange={() => toggle(todo.id)} />
        <span>{todo.title}</span>
      </li>
    </Measured>
  );
});
function WholeArrayList() {
  probe.count('TodoList');
  const todos = useStore((state) => state.todos);
  const toggle = useStore((state) => state.toggle);
  return (
    <ul>
      {todos.map((todo) => (
        <PropRow key={todo.id} todo={todo} toggle={toggle} />
      ))}
    </ul>
  );
}

const narrowTree = <Shell Header={Header} TodoList={NarrowList} ThemeBadge={ThemeBadge} />;
const wholeTree = <Shell Header={Header} TodoList={WholeArrayList} ThemeBadge={ThemeBadge} />;
export const zustandNarrow: Approach = {
  label: 'Zustand, a narrow selector in every component',
  element: () => narrowTree,
  reset: resetStore,
};
export const zustandWhole: Approach = {
  label: 'Zustand, the list selects the whole array, React.memo rows',
  element: () => wholeTree,
  reset: resetStore,
};
