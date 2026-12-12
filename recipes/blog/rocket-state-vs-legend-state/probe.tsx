// Counting, shared by the three apps. Two kinds of count, both counts and never timings:
//  - bump('render:Row#3') is called in the body of a component: that component rendered.
//  - <Probe id> is a React <Profiler>: its onRender is called when anything inside it committed.
import { Profiler, type ComponentType, type ReactNode } from 'react';

export const log: string[] = [];

export function bump(name: string): void {
  log.push(name);
}

export function Probe({ id, children }: { id: string; children?: ReactNode }) {
  return (
    <Profiler id={id} onRender={() => bump(`commit:${id}`)}>
      {children}
    </Profiler>
  );
}

export interface Todo {
  id: number;
  title: string;
  done: boolean;
}

export const initialTodos = (): Todo[] =>
  Array.from({ length: 20 }, (_, index) => ({
    id: index + 1,
    title: `Task ${index + 1}`,
    done: false,
  }));

/** What each library's app gives the driver: the app, and the writes the steps make. */
export interface Scenario {
  App: ComponentType;
  rename(name: string): void;
  toggleTheme(): void;
  editTitle(id: number, title: string): void;
  toggleDone(id: number): void;
  select(id: number): void;
  push(todo: Todo): void;
  remove(id: number): void;
  threeWritesInOneBatch(): void;
  swap(firstId: number, secondId: number): void;
}
