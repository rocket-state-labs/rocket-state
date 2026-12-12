// shared.tsx: shared by every approach: the todo type, the same 20 todos, the counters, and the app shell.
import {
  Profiler,
  memo,
  useEffect,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from 'react';

export interface Todo {
  id: number;
  title: string;
  done: boolean;
}

// 20 todos; the even ones start done.
export const initialTodos = (): Todo[] =>
  Array.from({ length: 20 }, (_unused, index) => ({
    id: index + 1,
    title: `Todo ${index + 1}`,
    done: (index + 1) % 2 === 0,
  }));

// Two kinds of count. `renders` is how many times a component function ran.
// `commits` is how many times React's <Profiler> reported an update committed inside it.
export const probe = {
  renders: new Map<string, number>(),
  commits: new Map<string, number>(),
  count(name: string) {
    probe.renders.set(name, (probe.renders.get(name) ?? 0) + 1);
  },
  reset() {
    probe.renders.clear();
    probe.commits.clear();
  },
};

// A <Profiler> that counts updates (never the mount) under the given id.
export function Measured({ id, children }: { id: string; children: ReactNode }) {
  return (
    <Profiler
      id={id}
      onRender={(_id, phase) => {
        if (phase !== 'mount') probe.commits.set(id, (probe.commits.get(id) ?? 0) + 1);
      }}
    >
      {children}
    </Profiler>
  );
}

// The five things the harness does to an app. Each approach fills in the first four.
export interface Controls {
  toggle(id: number): void;
  rename(id: number, title: string): void;
  setTheme(theme: string): void;
  finishAll(): void;
  tickApp(): void;
  tickProvider(): void;
}
export const controls: Controls = {
  toggle() {},
  rename() {},
  setTheme() {},
  finishAll() {},
  tickApp() {},
  tickProvider() {}, // only the Context approaches have a provider
};

// The same app shell for every approach. It has a piece of state of its own (`tick`), so the harness
// can re-render it for a reason that has nothing to do with the todos.
// With `memoChildren` the three children of the shell are wrapped in React.memo, to show what that
// does for every approach. The runner sets it before anything is drawn.
export const options = { memoChildren: false };
const memoized = new Map<ComponentType, ComponentType>();
const maybeMemo = (Component: ComponentType) => {
  if (!options.memoChildren) return Component;
  if (!memoized.has(Component)) memoized.set(Component, memo(Component));
  return memoized.get(Component)!;
};

export function Shell(props: {
  Header: ComponentType;
  TodoList: ComponentType;
  ThemeBadge: ComponentType;
}) {
  const Header = maybeMemo(props.Header);
  const TodoList = maybeMemo(props.TodoList);
  const ThemeBadge = maybeMemo(props.ThemeBadge);
  probe.count('App');
  const [, setTick] = useState(0);
  useEffect(() => {
    controls.tickApp = () => setTick((tick) => tick + 1);
  }, []);
  return (
    <main>
      <Measured id="Header">
        <Header />
      </Measured>
      <TodoList />
      <Measured id="ThemeBadge">
        <ThemeBadge />
      </Measured>
    </main>
  );
}

export interface Approach {
  label: string;
  // What to give React to render.
  element: () => ReactElement;
  // Put the state back to its start before a run.
  reset?: () => void;
}
