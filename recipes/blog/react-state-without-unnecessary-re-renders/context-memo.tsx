// Approach 2: the same one Context, but the actions are stable functions and each row is wrapped in React.memo.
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

interface AppValue {
  todos: Todo[];
  theme: string;
  toggle(id: number): void;
  rename(id: number, title: string): void;
  setTheme(theme: string): void;
  finishAll(): void;
}
const AppContext = createContext<AppValue | null>(null);
const useApp = () => useContext(AppContext)!;

function Provider({ children }: { children: ReactNode }) {
  const [todos, setTodos] = useState(initialTodos);
  const [theme, setTheme] = useState('dark');
  const [, setClock] = useState(0); // something the provider re-renders for that is not in the value
  useEffect(() => {
    controls.tickProvider = () => setClock((clock) => clock + 1);
  }, []);
  const toggle = useCallback(
    (id: number) =>
      setTodos((previous) =>
        previous.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo)),
      ),
    [],
  );
  const rename = useCallback(
    (id: number, title: string) =>
      setTodos((previous) => previous.map((todo) => (todo.id === id ? { ...todo, title } : todo))),
    [],
  );
  const finishAll = useCallback(
    () =>
      setTodos((previous) => previous.map((todo) => (todo.done ? todo : { ...todo, done: true }))),
    [],
  );
  const value = useMemo<AppValue>(
    () => ({ todos, theme, setTheme, toggle, rename, finishAll }),
    [todos, theme, toggle, rename, finishAll],
  );
  useEffect(() => {
    Object.assign(controls, value);
  }, [value]); // harness: lets the script call the actions
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

function Header() {
  probe.count('Header');
  const { todos } = useApp();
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
  const { todos, toggle } = useApp();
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
  const { theme } = useApp();
  return <p>{theme}</p>;
}

const tree = (
  <Provider>
    <Shell Header={Header} TodoList={TodoList} ThemeBadge={ThemeBadge} />
  </Provider>
);
export const contextMemo: Approach = {
  label: 'Context, one value, React.memo rows',
  element: () => tree,
};
