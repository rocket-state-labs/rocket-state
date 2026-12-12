// Approach 3: Context split three ways (todos, stable actions, theme), with React.memo rows.
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  controls,
  initialTodos,
  probe,
  Measured,
  Shell,
  type Approach,
  type Todo,
} from './shared.tsx';

interface Actions {
  toggle(id: number): void;
  rename(id: number, title: string): void;
  finishAll(): void;
}
const TodosContext = createContext<Todo[]>([]);
const ActionsContext = createContext<Actions | null>(null);
const ThemeContext = createContext('dark');

function Provider({ children }: { children: ReactNode }) {
  const [todos, setTodos] = useState(initialTodos);
  const [theme, setTheme] = useState('dark');
  const [, setClock] = useState(0); // something the provider re-renders for that is not in the value
  useEffect(() => {
    controls.tickProvider = () => setClock((clock) => clock + 1);
  }, []);
  const actions = useMemo<Actions>(
    () => ({
      toggle: (id) =>
        setTodos((previous) =>
          previous.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo)),
        ),
      rename: (id, title) =>
        setTodos((previous) =>
          previous.map((todo) => (todo.id === id ? { ...todo, title } : todo)),
        ),
      finishAll: () =>
        setTodos((previous) =>
          previous.map((todo) => (todo.done ? todo : { ...todo, done: true })),
        ),
    }),
    [],
  );
  useEffect(() => {
    Object.assign(controls, actions, { setTheme });
  }, [actions]); // harness
  return (
    <ActionsContext.Provider value={actions}>
      <TodosContext.Provider value={todos}>
        <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
      </TodosContext.Provider>
    </ActionsContext.Provider>
  );
}

function Header() {
  probe.count('Header');
  const todos = useContext(TodosContext);
  return <h1>{todos.filter((todo) => !todo.done).length} open</h1>;
}

const Row = memo(function Row({ todo, toggle }: { todo: Todo; toggle: (id: number) => void }) {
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

function TodoList() {
  probe.count('TodoList');
  const todos = useContext(TodosContext);
  const { toggle } = useContext(ActionsContext)!;
  return (
    <ul>
      {todos.map((todo) => (
        <Row key={todo.id} todo={todo} toggle={toggle} />
      ))}
    </ul>
  );
}

function ThemeBadge() {
  probe.count('ThemeBadge');
  return <p>{useContext(ThemeContext)}</p>;
}

const tree = (
  <Provider>
    <Shell Header={Header} TodoList={TodoList} ThemeBadge={ThemeBadge} />
  </Provider>
);
export const contextSplit: Approach = {
  label: 'Context split in three, React.memo rows',
  element: () => tree,
};
