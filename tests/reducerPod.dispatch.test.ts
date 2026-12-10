import { describe, it, expect, afterEach, expectTypeOf } from 'vitest';
import {
  restorePods,
  type ActionCreator,
  type ActionTypes,
  type ExactAction,
  type ReducerPod,
} from '../src';
import { reducerPod } from '../src/reducer';

type CounterAction =
  | { type: 'INCREMENT' }
  | { type: 'SET'; value: number }
  | { type: 'counter/reset'; reason: string };

function countReducer(count: number, action: CounterAction): number {
  switch (action.type) {
    case 'INCREMENT':
      return count + 1;
    case 'SET':
      return action.value;
    default:
      return 0;
  }
}

describe('reducerPod(): dispatch((type) => action)', () => {
  afterEach(() => {
    restorePods();
  });

  describe('the callback', () => {
    it('receives every action type under its own name', () => {
      const counter$ = reducerPod(countReducer, 0);
      const receivedNames: string[] = [];

      counter$.dispatch((type) => {
        receivedNames.push(type.INCREMENT, type.SET);
        return { type: type.INCREMENT };
      });

      expect(receivedNames).toEqual(['INCREMENT', 'SET']);
    });

    it('dispatches the action it returns', () => {
      const counter$ = reducerPod(countReducer, 0);

      counter$.dispatch((type) => ({ type: type.INCREMENT }));
      counter$.dispatch((type) => ({ type: type.SET, value: 7 }));

      expect(counter$.get()).toBe(7);
    });

    it('reaches a type that is not a valid name with brackets', () => {
      const counter$ = reducerPod(countReducer, 5);

      counter$.dispatch((type) => ({ type: type['counter/reset'], reason: 'test' }));

      expect(counter$.get()).toBe(0);
    });

    it('may ignore `type` and return an action it already holds', () => {
      const counter$ = reducerPod(countReducer, 0);
      const received: CounterAction = { type: 'SET', value: 3 };

      counter$.dispatch(() => received);

      expect(counter$.get()).toBe(3);
    });

    it('hands middleware the finished action, not the callback', () => {
      const observedActions: CounterAction[] = [];
      const counter$ = reducerPod(countReducer, 0, {
        middleware: [(action) => observedActions.push(action)],
      });

      counter$.dispatch((type) => ({ type: type.SET, value: 2 }));

      expect(observedActions).toEqual([{ type: 'SET', value: 2 }]);
    });

    it('works for actions that have no type field', () => {
      const total$ = reducerPod((total: number, amount: number) => total + amount, 0);

      total$.dispatch(() => 5);

      expect(total$.get()).toBe(5);
    });

    it('is called exactly once per dispatch', () => {
      const counter$ = reducerPod(countReducer, 0);
      let calls = 0;

      counter$.dispatch((type) => {
        calls += 1;
        return { type: type.INCREMENT };
      });

      expect(calls).toBe(1);
    });
  });

  describe('the removed object form', () => {
    it('throws a message that says what to write instead', () => {
      const counter$ = reducerPod(countReducer, 0);
      const dispatchAnything = counter$.dispatch as unknown as (action: unknown) => void;

      expect(() => dispatchAnything({ type: 'INCREMENT' })).toThrow(
        'Rocket State: dispatch() takes a function: dispatch((type) => ({ type: type.NAME }))',
      );
      expect(counter$.get()).toBe(0);
    });
  });

  describe('types', () => {
    it('names exactly the action types of the union', () => {
      expectTypeOf<ActionTypes<CounterAction>>().toEqualTypeOf<{
        readonly INCREMENT: 'INCREMENT';
        readonly SET: 'SET';
        readonly 'counter/reset': 'counter/reset';
      }>();
    });

    it('accepts a callback that returns a complete action', () => {
      type Dispatch = (createAction: ActionCreator<CounterAction>) => void;

      expectTypeOf<Dispatch>().toBeCallableWith((type) => ({ type: type.SET, value: 1 }));
      expectTypeOf<Dispatch>().toBeCallableWith((type) => ({ type: type.INCREMENT }));
    });

    it('rejects an action whose required field is missing', () => {
      type MissingValue = (type: ActionTypes<CounterAction>) => { type: 'SET' };

      expectTypeOf<MissingValue>().not.toMatchTypeOf<ActionCreator<CounterAction>>();
    });

    it('rejects a field the action does not declare', () => {
      type Created = { type: 'INCREMENT'; value: number };
      type WithExtraField = (type: ActionTypes<CounterAction>) => Created;

      expectTypeOf<WithExtraField>().not.toMatchTypeOf<
        ActionCreator<CounterAction, Created> & ExactAction<CounterAction, Created>
      >();
      // The error names the field
      expectTypeOf<ExactAction<CounterAction, Created>>().toEqualTypeOf<{
        'a field this action does not have': 'value';
      }>();
    });

    it('accepts a payload written as a literal, without `as const`', () => {
      type Theme = 'light' | 'dark';
      type SettingsAction =
        | { type: 'setTheme'; theme: Theme }
        | { type: 'setSize'; size: 1 | 2 | 3 }
        | { type: 'setTags'; tags: string[] };
      const settings$ = reducerPod(
        (state: { theme: Theme }, action: SettingsAction) =>
          action.type === 'setTheme' ? { theme: action.theme } : state,
        { theme: 'light' },
      );

      settings$.dispatch((type) => ({ type: type.setTheme, theme: 'dark' }));
      settings$.dispatch((type) => ({ type: type.setSize, size: 2 }));
      settings$.dispatch((type) => ({ type: type.setTags, tags: ['a', 'b'] }));
      // The type written as a string, as in Redux
      settings$.dispatch(() => ({ type: 'setTheme', theme: 'dark' }));

      expect(settings$.theme.get()).toBe('dark');
    });

    it('can be called by a helper that is generic over the action', () => {
      function dispatchLater<State, Action>(pod$: ReducerPod<State, Action>, action: Action) {
        return () => pod$.dispatch(() => action);
      }
      const counter$ = reducerPod(countReducer, 0);

      dispatchLater(counter$, { type: 'SET', value: 4 })();

      expect(counter$.get()).toBe(4);
    });

    it('rejects a field of the wrong type', () => {
      type WrongValue = (type: ActionTypes<CounterAction>) => { type: 'SET'; value: string };

      expectTypeOf<WrongValue>().not.toMatchTypeOf<ActionCreator<CounterAction>>();
    });

    it('no longer accepts an action object', () => {
      const counter$ = reducerPod(countReducer, 0);

      expectTypeOf(counter$.dispatch).parameter(0).not.toMatchTypeOf<CounterAction>();
    });
  });

  describe('a reducer that takes any action, as a Redux Toolkit slice reducer does', () => {
    /** Redux's own `UnknownAction`: any string as the type, any other field. */
    type AnyAction = { type: string; [field: string]: unknown };
    interface Todo {
      id: number;
      text: string;
    }

    function todosReducer(todos: Todo[], action: AnyAction): Todo[] {
      return action.type === 'todos/added' ? [...todos, action.payload as Todo] : todos;
    }
    /** What a slice's action creator returns: a literal type and a payload. */
    function todoAdded(todo: Todo) {
      return { type: 'todos/added' as const, payload: todo };
    }

    it('dispatches what an action creator returns', () => {
      const todos$ = reducerPod(todosReducer, []);

      todos$.dispatch(() => todoAdded({ id: 1, text: 'Fuel' }));

      expect(todos$.get()).toEqual([{ id: 1, text: 'Fuel' }]);
    });

    it('accepts an action written out in the callback', () => {
      const todos$ = reducerPod(todosReducer, []);

      todos$.dispatch(() => ({ type: 'todos/added', payload: { id: 2, text: 'Board' } }));

      expect(todos$.get()).toEqual([{ id: 2, text: 'Board' }]);
    });

    it('still rejects an action without a type', () => {
      const todos$ = reducerPod(todosReducer, []);

      expectTypeOf(todos$.dispatch).toBeCallableWith(() => todoAdded({ id: 1, text: 'Fuel' }));
      expectTypeOf<() => { payload: Todo }>().not.toMatchTypeOf<ActionCreator<AnyAction>>();
    });
  });
});
