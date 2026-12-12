// lines.mjs: a badge that shows how many lines the cart has. A quantity change on one line changes
// the list and not the number of lines: which setups run the badge for it? Counts of render
// calls, never timings. Run: node lines.mjs
import { rootElement } from './dom.mjs';
import { act, createContext, createElement, memo, useContext, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createStore, useStore } from 'zustand';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

const startLines = [
  { id: 'fuel-cell', quantity: 1 },
  { id: 'antenna', quantity: 1 },
];
const runs = { LineCount: 0, 'LineCount memo child': 0, FuelCellQuantity: 0 };
const withQuantity = (lines, id, quantity) =>
  lines.map((line) => (line.id === id ? { ...line, quantity } : line));
const fuelCellOf = (lines) => lines.find((line) => line.id === 'fuel-cell').quantity;
let setQuantity = (_id = '', _quantity = 0) => {};

// 1. A context that holds the lines
const LinesContext = createContext(startLines);
function LinesProvider({ children = null }) {
  const [lines, setLines] = useState(startLines);
  useEffect(() => {
    setQuantity = (id, quantity) => setLines((current) => withQuantity(current, id, quantity));
  }, []);
  return createElement(LinesContext.Provider, { value: lines }, children);
}
function LineCountFromContext() {
  runs.LineCount += 1;
  return createElement('span', null, `${useContext(LinesContext).length} lines`);
}
function QuantityFromContext() {
  runs.FuelCellQuantity += 1;
  return createElement('span', null, `${fuelCellOf(useContext(LinesContext))} fuel cells`);
}

// 2. The same context, and the badge hands the number to a React.memo child
/** @param {{ count: number }} props */
function LineCountText({ count }) {
  runs['LineCount memo child'] += 1;
  return createElement('span', null, `${count} lines`);
}
const MemoLineCountText = memo(LineCountText);
function LineCountThroughMemoChild() {
  runs.LineCount += 1;
  return createElement(MemoLineCountText, { count: useContext(LinesContext).length });
}

// 3. A Zustand store made by the provider, carried by a context, read with selectors
const createLinesStore = () => createStore(() => ({ lines: startLines }));
const StoreContext = createContext(createLinesStore());
function StoreProvider({ children = null }) {
  const [store] = useState(createLinesStore);
  useEffect(() => {
    setQuantity = (id, quantity) =>
      store.setState((state) => ({ lines: withQuantity(state.lines, id, quantity) }));
  }, []);
  return createElement(StoreContext.Provider, { value: store }, children);
}
function LineCountFromStore() {
  runs.LineCount += 1;
  return createElement(
    'span',
    null,
    `${useStore(useContext(StoreContext), (state) => state.lines.length)} lines`,
  );
}
function QuantityFromStore() {
  runs.FuelCellQuantity += 1;
  return createElement(
    'span',
    null,
    `${useStore(useContext(StoreContext), (state) => fuelCellOf(state.lines))} fuel cells`,
  );
}

// 4. A Rocket State pod made by the provider, carried by a context, read with selectors
const PodContext = createContext(pod(startLines));
function PodProvider({ children = null }) {
  const [lines$] = useState(() => pod(startLines));
  useEffect(() => {
    setQuantity = (id, quantity) => lines$.set((current) => withQuantity(current, id, quantity));
  }, []);
  return createElement(PodContext.Provider, { value: lines$ }, children);
}
function LineCountFromPod() {
  runs.LineCount += 1;
  const lines$ = useContext(PodContext);
  return createElement('span', null, `${usePodValue(() => lines$.get().length)} lines`);
}
function QuantityFromPod() {
  runs.FuelCellQuantity += 1;
  const lines$ = useContext(PodContext);
  return createElement('span', null, `${usePodValue(() => fuelCellOf(lines$.get()))} fuel cells`);
}

const setups = [
  {
    name: 'Context holding the lines',
    Provider: LinesProvider,
    LineCount: LineCountFromContext,
    Quantity: QuantityFromContext,
  },
  {
    name: 'Context, the badge hands the count to a React.memo child',
    Provider: LinesProvider,
    LineCount: LineCountThroughMemoChild,
    Quantity: QuantityFromContext,
  },
  {
    name: 'Zustand selectors',
    Provider: StoreProvider,
    LineCount: LineCountFromStore,
    Quantity: QuantityFromStore,
  },
  {
    name: 'Rocket State selectors',
    Provider: PodProvider,
    LineCount: LineCountFromPod,
    Quantity: QuantityFromPod,
  },
];

for (const { name, Provider, LineCount, Quantity } of setups) {
  const root = createRoot(rootElement);
  await act(async () =>
    root.render(createElement(Provider, null, createElement(LineCount), createElement(Quantity))),
  );
  for (const counter of Object.keys(runs)) runs[counter] = 0;
  await act(async () => setQuantity('fuel-cell', 2));
  console.log(
    `${name}: fuel cell quantity 1 -> 2: LineCount badge ran ${runs.LineCount}x (its memo child ${runs['LineCount memo child']}x), quantity reader ran ${runs.FuelCellQuantity}x; screen "${rootElement.textContent}"`,
  );
  await act(async () => root.unmount());
}
