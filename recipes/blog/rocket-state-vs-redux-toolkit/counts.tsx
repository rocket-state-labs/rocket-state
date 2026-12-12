// counts.tsx: what runs when one cart action is dispatched, with twenty components that show
// other fields and one that shows the cart's item count. React in jsdom, under act, with
// <Profiler>. Counts only, never timings.
import { act, Profiler, type ProfilerOnRenderCallback, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { Provider, useSelector } from 'react-redux';
import { pod } from 'rocket-state';
import { reducerPod } from 'rocket-state/reducer';
import { usePodValue } from 'rocket-state/react';
import { added, cartSlice } from './cartSlice.ts';
import { newRoot } from './dom.ts';

const FIELD_COUNT = 20;
const fieldNames = Array.from({ length: FIELD_COUNT }, (_unused, index) => `field${index}`);
const initialFields: Record<string, string> = Object.fromEntries(
  fieldNames.map((name) => [name, name.toUpperCase()]),
);

const counts = { fieldReads: 0, fieldRenders: 0, countRenders: 0 };
const onFieldRender: ProfilerOnRenderCallback = (_id, phase) => {
  if (phase === 'update') counts.fieldRenders += 1;
};
const onCountRender: ProfilerOnRenderCallback = (_id, phase) => {
  if (phase === 'update') counts.countRenders += 1;
};

// Redux Toolkit and React Redux: every component reads with a selector
const fieldsSlice = createSlice({
  name: 'fields',
  initialState: initialFields,
  reducers: {
    renamed(state, action: PayloadAction<{ name: string; value: string }>) {
      state[action.payload.name] = action.payload.value;
    },
  },
});
const store = configureStore({ reducer: { cart: cartSlice.reducer, fields: fieldsSlice.reducer } });
type RootState = ReturnType<typeof store.getState>;

function ReduxField({ name }: { name: string }) {
  const value = useSelector((state: RootState) => {
    counts.fieldReads += 1;
    return state.fields[name];
  });
  return <i>{value}</i>;
}
function ReduxCount() {
  return <b>{useSelector((state: RootState) => state.cart.items.length)}</b>;
}
function ReduxApp() {
  return (
    <Provider store={store}>
      {fieldNames.map((name) => (
        <Profiler key={name} id={name} onRender={onFieldRender}>
          <ReduxField name={name} />
        </Profiler>
      ))}
      <Profiler id="count" onRender={onCountRender}>
        <ReduxCount />
      </Profiler>
    </Provider>
  );
}

// Pods: each field is a pod of its own
const cart$ = reducerPod(cartSlice.reducer, cartSlice.getInitialState());
const fields$ = pod(initialFields);

function PodField({ name }: { name: string }) {
  return <i>{usePodValue(fields$[name])}</i>;
}
// The same read written as a function, so that its runs can be counted
function PodFieldFunction({ name }: { name: string }) {
  const value = usePodValue(() => {
    counts.fieldReads += 1;
    return fields$[name].get();
  });
  return <i>{value}</i>;
}
function PodCount() {
  return <b>{usePodValue(() => cart$.items.get().length)}</b>;
}
function PodApp({ asFunction }: { asFunction: boolean }) {
  const Field = asFunction ? PodFieldFunction : PodField;
  return (
    <>
      {fieldNames.map((name) => (
        <Profiler key={name} id={name} onRender={onFieldRender}>
          <Field name={name} />
        </Profiler>
      ))}
      <Profiler id="count" onRender={onCountRender}>
        <PodCount />
      </Profiler>
    </>
  );
}

async function measure(label: string, app: ReactElement, dispatch: () => void): Promise<void> {
  const root = createRoot(newRoot());
  await act(async () => root.render(app));
  Object.assign(counts, { fieldReads: 0, fieldRenders: 0, countRenders: 0 });
  await act(async () => dispatch());
  console.log(`${label} | ${JSON.stringify(counts)}`);
  await act(async () => root.unmount());
}

const fuelCell = { id: 'fuel-cell', price: 40 };
await measure('Redux Toolkit and React Redux', <ReduxApp />, () => store.dispatch(added(fuelCell)));
await measure('Pods, each field read as a pod', <PodApp asFunction={false} />, () =>
  cart$.dispatch(() => added(fuelCell)),
);
await measure('Pods, each field read as a function', <PodApp asFunction />, () =>
  cart$.dispatch(() => added(fuelCell)),
);
