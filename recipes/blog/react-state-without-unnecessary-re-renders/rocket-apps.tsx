// Approaches 6 and 7: Rocket State pods. 6 renders each row with <Satellite> leaves; 7 uses ordinary components with usePodValue.
import { launchPods, pod, type Pod } from 'rocket-state';
import { Satellite, usePodValue } from 'rocket-state/react';
import {
  controls,
  initialTodos,
  probe,
  Measured,
  Shell,
  type Approach,
  type Todo,
} from './shared.tsx';

const app$ = pod({ todos: initialTodos(), theme: 'dark' });
const openCount$ = pod(() => app$.todos.get().filter((todo) => !todo.done).length);

const resetPods = () => {
  app$.set({ todos: initialTodos(), theme: 'dark' });
  // Harness: lets the script call the actions. A todo's pod is app$.todos[position]; ids start at 1.
  controls.toggle = (id) => app$.todos[id - 1].done.set((done) => !done);
  controls.rename = (id, title) => app$.todos[id - 1].title.set(title);
  controls.setTheme = (theme) => app$.theme.set(theme);
  controls.finishAll = () =>
    launchPods(() => {
      app$.todos.peek().forEach((todo, position) => {
        if (!todo.done) app$.todos[position].done.set(true);
      });
    });
};

function Header() {
  probe.count('Header');
  return <h1>{usePodValue(openCount$)} open</h1>;
}

function ThemeBadge() {
  probe.count('ThemeBadge');
  return <p>{usePodValue(app$.theme)}</p>;
}

// 6: the row function and two <Satellite> leaves. The row function runs only when a pod it reads directly changes.
function LeafList() {
  probe.count('TodoList');
  return (
    <ul>
      <Satellite.Each pod={app$.todos} keyExtractor={(todo) => todo.id}>
        {(todo$) => {
          probe.count('Row');
          return (
            <Measured id={`Row:${todo$.id.peek()}`}>
              <li>
                <Satellite>
                  {() => {
                    probe.count('Checkbox');
                    return (
                      <input
                        type="checkbox"
                        checked={todo$.done.get()}
                        onChange={() => todo$.done.set((done) => !done)}
                      />
                    );
                  }}
                </Satellite>
                <Satellite>
                  {() => {
                    probe.count('Title');
                    return <span>{todo$.title.get()}</span>;
                  }}
                </Satellite>
              </li>
            </Measured>
          );
        }}
      </Satellite.Each>
    </ul>
  );
}

// 7: the row is an ordinary component that reads two fields with usePodValue.
function HookRow({ todo$ }: { todo$: Pod<Todo> }) {
  probe.count('Row');
  const done = usePodValue(todo$.done);
  const title = usePodValue(todo$.title);
  return (
    <Measured id={`Row:${todo$.id.peek()}`}>
      <li>
        <input type="checkbox" checked={done} onChange={() => todo$.done.set(!done)} />
        <span>{title}</span>
      </li>
    </Measured>
  );
}
function HookList() {
  probe.count('TodoList');
  return (
    <ul>
      <Satellite.Each pod={app$.todos} keyExtractor={(todo) => todo.id}>
        {(todo$) => <HookRow todo$={todo$} />}
      </Satellite.Each>
    </ul>
  );
}

const leafTree = <Shell Header={Header} TodoList={LeafList} ThemeBadge={ThemeBadge} />;
const hookTree = <Shell Header={Header} TodoList={HookList} ThemeBadge={ThemeBadge} />;
export const rocketLeaves: Approach = {
  label: 'Rocket State pods, <Satellite> leaves in each row',
  element: () => leafTree,
  reset: resetPods,
};
export const rocketHooks: Approach = {
  label: 'Rocket State pods, rows are components with usePodValue',
  element: () => hookTree,
  reset: resetPods,
};
