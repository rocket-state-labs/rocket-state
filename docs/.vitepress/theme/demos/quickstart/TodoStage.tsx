import React, { useRef } from 'react';
import { launchPods, pod } from 'rocket-state';
import { Satellite, usePodValue } from 'rocket-state/react';
import type { DemoProps } from '../mount';
import type { Chapter } from '../syntax/chapters';
import { stayQuiet, useRenderFlash } from '../syntax/flash';
import { Cell, Part } from '../syntax/mission';
import { SyntaxStage } from '../syntax/SyntaxStage';

/**
 * The quickstart's todo list, running: the app the page is about to build, on the
 * home page's stage. Its state and components are the ones the page's steps write
 * (`todos.ts`, `derived.ts`, `actions.ts`, `TodoApp.tsx`); the only thing added is
 * `useRenderFlash`, which makes a piece flash when React renders it.
 *
 * Keep it and `docs/learn/quickstart.md` alike.
 */

interface Todo {
  id: number;
  title: string;
  done: boolean;
}

const startingTodos = (): Todo[] => [
  { id: 1, title: 'Read the docs', done: false },
  { id: 2, title: 'Install Rocket State', done: true },
  { id: 3, title: 'Build a todo list', done: false },
];

function createTodoApp() {
  const todos$ = pod<Todo[]>(startingTodos(), { identify: 'Todos' });
  const openCount$ = pod(() => todos$.get().filter((todo) => !todo.done).length, {
    identify: 'Open count',
  });
  let nextId = 4;

  return {
    todos$,
    openCount$,
    addTodo(title: string) {
      todos$.push({ id: nextId, title, done: false });
      nextId += 1;
    },
    clearDone() {
      todos$.remove((todo) => todo.done);
    },
    finishAll() {
      launchPods(() => {
        todos$.peek().forEach((_todo, index) => todos$[index].done.set(true));
      });
    },
    /** Back to where the page starts, without showing it as a change. */
    reset() {
      stayQuiet();
      nextId = 4;
      todos$.set(startingTodos());
    },
  };
}

type TodoApp = ReturnType<typeof createTodoApp>;

function createChapter(app: TodoApp): Chapter {
  return {
    id: 'quickstart',
    title: 'The todo list',
    apis: ['pod', 'usePodValue', '<Satellite>', '<Satellite.Each>'],
    point:
      'This is the app the six steps below build. Each line is real, and so is what flashes: a piece flashes when React renders it. TodoApp itself is never rendered again.',
    parts: ['app', 'header', 'actions', 'list', 'row'],
    autoplay: [
      { line: 1, wait: 1500 },
      { line: 1, wait: 1500 },
      { line: 2, wait: 1600 },
      { line: 3, wait: 1700 },
      { line: 4, wait: 1800 },
      { line: 5, wait: 1800 },
    ],
    lines: [
      { text: '// Run a line. Only what read the thing it changes renders.' },
      {
        text: 'todos$[0].done.set((done) => !done); // tick the first box',
        run: () => app.todos$[0].done.set((done) => !done),
      },
      {
        text: "todos$[0].title.set('Ship it');",
        run: () => app.todos$[0].title.set('Ship it'),
        undo: {
          text: "todos$[0].title.set('Read the docs');",
          run: () => app.todos$[0].title.set('Read the docs'),
        },
      },
      {
        text: "addTodo('Write a test'); // todos$.push(...)",
        run: () => app.addTodo('Write a test'),
        undo: {
          text: "todos$.remove((todo) => todo.title === 'Write a test');",
          run: () => app.todos$.remove((todo) => todo.title === 'Write a test'),
        },
      },
      { text: 'clearDone(); // todos$.remove((todo) => todo.done)', run: () => app.clearDone() },
      { text: 'finishAll(); // every todo, inside one launchPods()', run: () => app.finishAll() },
    ],
  };
}

// ------------------------------------------------------------------ the pieces

function Header({ app }: { app: TodoApp }) {
  const openCount = usePodValue(app.openCount$);
  return (
    <Part id="header" label="Header" className="qs-header">
      <span className="sx-big">
        {openCount}
        <small>open</small>
      </span>
    </Part>
  );
}

function TodoRow({ todo$ }: { todo$: TodoApp['todos$'][number] }) {
  const id = todo$.id.peek();
  const { partRef } = useRenderFlash(`row-${id}`, true);
  return (
    <div ref={partRef} className="sx-crew-row qs-row" data-part={`row-${id}`}>
      <Satellite>
        {() => (
          <Cell id={`row-${id}-done`}>
            <input
              type="checkbox"
              aria-label="Done"
              checked={todo$.done.get()}
              onChange={() => todo$.done.set((done) => !done)}
            />
          </Cell>
        )}
      </Satellite>
      <Satellite>{() => <Cell id={`row-${id}-title`}>{todo$.title.get()}</Cell>}</Satellite>
    </div>
  );
}

const TodoPanel = React.memo(function TodoPanel({ app }: { app: TodoApp }) {
  return (
    <div className="sx-mission qs-app">
      <header className="sx-mission-head">
        <span className="sx-mission-title">
          <i />
          Todo app
        </span>
        <Part id="app" label="TodoApp renders" className="qs-renders">
          {null}
        </Part>
      </header>
      <div className="qs-grid">
        <Header app={app} />
        <Part id="actions" label="Buttons" className="qs-actions">
          <span className="qs-buttons">
            <button type="button" onClick={() => app.addTodo('New todo')}>
              Add
            </button>
            <button type="button" onClick={() => app.clearDone()}>
              Clear done
            </button>
            <button type="button" onClick={() => app.finishAll()}>
              Finish all
            </button>
          </span>
        </Part>
        <Part id="list" label="<Satellite.Each>" className="qs-list">
          <Satellite.Each pod={app.todos$}>{(todo$) => <TodoRow todo$={todo$} />}</Satellite.Each>
        </Part>
      </div>
    </div>
  );
});

export function QuickstartStage(props: DemoProps) {
  const appRef = useRef<{ app: TodoApp; chapters: Chapter[] } | null>(null);
  if (appRef.current === null) {
    const app = createTodoApp();
    appRef.current = { app, chapters: [createChapter(app)] };
  }
  const { app, chapters } = appRef.current;
  return (
    <SyntaxStage
      {...props}
      chapters={chapters}
      isStacked
      fileName="TodoApp.tsx"
      panel={<TodoPanel app={app} />}
      prepare={app.reset}
    />
  );
}
