/**
 * Compile-time contract check (not a runtime test: Vitest does not pick this file up).
 *
 * This is the library's original usage example, the API as its specification shows
 * it to users, with real imports. `pnpm typecheck` fails if
 * the public types ever stop accepting the documented usage.
 */
import React from 'react';
import {
  launchPods,
  origin,
  pod,
  persist,
  restorePods,
  satellite,
  liftoff,
  type ComputedPod,
  type Pod,
  type ReadonlyPod,
  type StorageAdapter,
} from '../src';
import { asyncPod } from '../src/async';
import { rocketStateReduxDevTools } from '../src/devtools';
import { Satellite, usePod, usePodValue, useSatellite } from '../src/react';
import { reducerPod } from '../src/reducer';

declare const __DEV__: boolean;
declare const AsyncStorage: StorageAdapter;
declare function isEqual(first: unknown, second: unknown): boolean;
declare function saveProfileToServer(profile: { username: string; bio: string }): Promise<void>;

// 1. Core pods
const exampleArrayPod$ = pod<string[]>([]);
const exampleIntegerPod$ = pod<number>(0);
const exampleBooleanPod$ = pod<boolean>(false);
const exampleCustomTypePod$ = pod<{ name: string; age: number }>({ name: '', age: 0 });
export const exampleMapPod$ = pod<Map<string, number>>(new Map());
export const exampleSetPod$ = pod<Set<string>>(new Set());
export const exampleDatePod$ = pod<Date>(new Date());

const [unsubscribe, subscribe] = exampleArrayPod$.onChange((value, previousValue) => {
  console.log('Array Pod changed from', previousValue, 'to', value);
});
unsubscribe();
subscribe();
exampleArrayPod$.push('d');
exampleArrayPod$.remove((item) => item === 'a');

// 2. Computed pods
const subtotal$ = pod(100);
const taxRate$ = pod(0.08);
const total$ = pod(() => subtotal$.get() * (1 + taxRate$.get()), { identify: 'Cart Total' });
export const totalIsComputed: ComputedPod<number> = total$;
subtotal$.set(250);
taxRate$.set((previousRate) => previousRate + 0.01);
export const explicitComputed$: ComputedPod<number> = pod<number>(() => subtotal$.get());
export const computedWithComparator$: ComputedPod<number> = pod(
  () => subtotal$.get(),
  (newValue, oldValue) => newValue > oldValue,
);

// 3. Comparators & options
export const examplePod$ = pod<number>(0, (_newValue, _oldValue) => true);
export const examplePod2$ = pod<number>(0, (newValue, oldValue) => !Object.is(newValue, oldValue));
export const examplePod4$ = pod<number>(0, (newValue, oldValue) => newValue > oldValue);
export const examplePod5$ = pod<number>(0, (newValue, oldValue) => !isEqual(newValue, oldValue));
export const configuredPod$ = pod<number>(0, {
  identify: 'Configured Pod',
  shouldUpdate: (newValue, oldValue) => newValue !== oldValue,
});

// 4. Persistence
const settings$ = pod(
  { theme: 'dark', notifications: true },
  { identify: 'App Settings', persist: persist('app-settings') },
);
export const settingsHydrated: ReadonlyPod<boolean> = settings$.isHydrated;
export const nativeSettings$ = pod(
  { theme: 'dark' },
  { persist: persist({ key: 'app-settings', storage: AsyncStorage }) },
);

// 5. Reactive tracking
const [disconnect, connect] = satellite(() => {
  console.log('Tracking array pod:', exampleArrayPod$.get());
  console.log('Peeking at integer pod:', exampleIntegerPod$.peek());
  console.log('Peeking at boolean pod:', exampleBooleanPod$.peek());
  console.log('Peeking at custom type pod:', exampleCustomTypePod$.peek());
});
disconnect();
connect();

const readyState$ = pod({ ok: false });
export const readyPromise: Promise<true> = liftoff(readyState$.ok);
const [cancel, land] = liftoff(
  () => readyState$.ok.get(),
  () => console.log("Don't worry, it's ok"),
);
readyState$.ok.set(true);
readyState$.ok.set(false);
land();
readyState$.ok.set(true);
cancel();

// 6. Batching
const doManyChanges = () => {
  exampleArrayPod$.set(['a', 'b', 'c']);
  exampleIntegerPod$.set(42);
  exampleBooleanPod$.set(true);
  exampleCustomTypePod$.set({ name: 'John Doe', age: 30 });
};
launchPods(() => {
  doManyChanges();
});

// 7. React integration
const appState$ = pod({ selected: 1, theme: 'dark', count: 0 });

export const Component = ({ id }: { id: number }) => {
  const theme: string = usePodValue(appState$.theme);
  const isSelected: boolean = usePodValue(() => id === appState$.selected.get());
  const isSelectedAndTheme = usePodValue(() => ({
    isSelected: id === appState$.selected.get(),
    theme: appState$.theme.get(),
    count: appState$.count.peek(),
  }));
  const stableSelection = usePodValue(
    () => ({
      isSelected: id === appState$.selected.get(),
      theme: appState$.theme.get(),
    }),
    (next, prev) => next.isSelected === prev.isSelected && next.theme === prev.theme,
  );
  const localDraft$ = usePod({ text: '' });
  useSatellite(() => {
    console.log('Draft changed:', localDraft$.text.get());
  });
  console.log(isSelected, isSelectedAndTheme.count, stableSelection.theme);
  return <div>{theme}</div>;
};

const messagesState$ = pod({
  messages: [{ id: 1, text: 'Launch sequence initiated' }],
  count: 1,
});

export function MessageFeed({ localVar }: { localVar: string }) {
  return (
    <div>
      <span>
        Total: <Satellite>{messagesState$.count}</Satellite>
      </span>
      <Satellite identify="Message Header">
        {() => <h3>{messagesState$.count.get()} active messages</h3>}
      </Satellite>
      <Satellite.Each pod={messagesState$.messages} keyExtractor={(message) => message.id}>
        {(message$) => (
          <div>
            <Satellite>{message$.text}</Satellite> {localVar}
          </div>
        )}
      </Satellite.Each>
      <Satellite.Each pod={messagesState$.messages}>
        {(message$, index) => {
          const messagePod: Pod<{ id: number; text: string }> = message$;
          return <i>{index + messagePod.text.get()}</i>;
        }}
      </Satellite.Each>
    </div>
  );
}

// 8. reducerPod
type Action = { type: 'increment' } | { type: 'decrement' } | { type: 'set'; payload: number };

const counterReducer = (state: { count: number }, action: Action) => {
  switch (action.type) {
    case 'increment':
      return { count: state.count + 1 };
    case 'decrement':
      return { count: state.count - 1 };
    case 'set':
      return { count: action.payload };
    default:
      return state;
  }
};

const counter$ = reducerPod(
  counterReducer,
  { count: 0 },
  {
    identify: 'Counter',
    devtools: true,
    middleware: [(action, _prevState, nextState) => console.log(action.type, nextState)],
  },
);
console.log(counter$.count.get());
counter$.dispatch((type) => ({ type: type.increment }));
counter$.dispatch((type) => ({ type: type.set, payload: 10 }));

// origin(): the last argument of any write
counter$.dispatch((type) => ({ type: type.increment }), origin('Toolbar'));
exampleArrayPod$.push('e', origin('AddButton'));
launchPods(() => {
  exampleIntegerPod$.set(1);
  exampleBooleanPod$.set(true);
}, origin('SettingsScreen'));

// 9. asyncPod
const userPod$ = asyncPod(
  async (userId: string): Promise<{ id: string; name: string }> => {
    const response = await fetch(`/api/users/${userId}`);
    return response.json();
  },
  { initialArgs: ['user-1'], identify: 'User AsyncPod' },
);

export async function loadUser(): Promise<void> {
  await liftoff(userPod$.isReady);
  console.log('Loaded user:', userPod$.data.get()?.name);
  console.log('Loading state:', userPod$.isLoading.get());
  console.log('Error state:', userPod$.error.get());
  await userPod$.fetch('user-2');
}

// 10. Snapshots, rollbacks & read-only views
const profilePod$ = pod({ username: 'rocket_dev', bio: 'Building fast apps' });

export async function saveProfile(): Promise<void> {
  const savepoint = profilePod$.snapshot();
  profilePod$.username.set('new_handle');
  try {
    await saveProfileToServer(profilePod$.peek());
  } catch {
    profilePod$.restore(savepoint);
  }
  profilePod$.reset();
}

const authInternal$ = pod({ token: null as string | null, isAuthenticated: false });
export const auth$ = authInternal$.readonly();
export const tokenView: ReadonlyPod<string | null> = auth$.token;

// 11. DevTools, SSR hydration & restoration
if (__DEV__) rocketStateReduxDevTools.enable();

export const [disconnectAuth] = satellite(
  () => {
    console.log('Auth state:', auth$.get());
  },
  { identify: 'Auth Satellite' },
);

auth$.onChange(
  (value, previousValue) => {
    console.log('Auth state changed from', previousValue, 'to', value);
  },
  { identify: 'Auth onChange' },
);

export const MyComponent = () => {
  const value = usePodValue(() => appState$.count.get(), { identify: 'MyComponent usePodValue' });
  return <div>{value}</div>;
};

appState$.hydrate({ selected: 2, theme: 'light', count: 5 });
restorePods();
restorePods({ except: [settings$] });
restorePods({ only: [appState$, profilePod$] });
