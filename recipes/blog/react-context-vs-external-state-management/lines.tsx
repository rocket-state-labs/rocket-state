// lines.tsx: a badge that shows how many lines the cart has. A quantity change on one line changes
// the list and not the number of lines: which setups run the badge for it? Counts of render
// calls, never timings. Run: npx tsx lines.tsx
import { rootElement } from './dom.ts';
import { act, createContext, memo, useContext, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { createStore, useStore, type StoreApi } from 'zustand';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

interface Line {
  id: string;
  quantity: number;
}
const startLines: Line[] = [
  { id: 'fuel-cell', quantity: 1 },
  { id: 'antenna', quantity: 1 },
];
const runs = { LineCount: 0, 'LineCount memo child': 0, FuelCellQuantity: 0 };
const withQuantity = (lines: Line[], id: string, quantity: number) =>
  lines.map((line) => (line.id === id ? { ...line, quantity } : line));
const fuelCellOf = (lines: Line[]) => lines.find((line) => line.id === 'fuel-cell')!.quantity;
let setQuantity = (_id: string, _quantity: number) => {};

// 1. A context that holds the lines
const LinesContext = createContext<Line[]>([]);
function LinesProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState(startLines);
  useEffect(() => {
    setQuantity = (id, quantity) => setLines((current) => withQuantity(current, id, quantity));
  }, []);
  return <LinesContext.Provider value={lines}>{children}</LinesContext.Provider>;
}
function LineCountFromContext() {
  runs.LineCount += 1;
  return <span>{useContext(LinesContext).length} lines</span>;
}
function QuantityFromContext() {
  runs.FuelCellQuantity += 1;
  return <span>{fuelCellOf(useContext(LinesContext))} fuel cells</span>;
}

// 2. The same context, and the badge hands the number to a React.memo child
const LineCountText = memo(function LineCountText({ count }: { count: number }) {
  runs['LineCount memo child'] += 1;
  return <span>{count} lines</span>;
});
function LineCountThroughMemoChild() {
  runs.LineCount += 1;
  return <LineCountText count={useContext(LinesContext).length} />;
}

// 3. A Zustand store made by the provider, carried by a context, read with selectors
const StoreContext = createContext<StoreApi<{ lines: Line[] }> | null>(null);
function StoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => createStore<{ lines: Line[] }>()(() => ({ lines: startLines })));
  useEffect(() => {
    setQuantity = (id, quantity) =>
      store.setState((state) => ({ lines: withQuantity(state.lines, id, quantity) }));
  }, []);
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}
function LineCountFromStore() {
  runs.LineCount += 1;
  return <span>{useStore(useContext(StoreContext)!, (state) => state.lines.length)} lines</span>;
}
function QuantityFromStore() {
  runs.FuelCellQuantity += 1;
  return (
    <span>
      {useStore(useContext(StoreContext)!, (state) => fuelCellOf(state.lines))} fuel cells
    </span>
  );
}

// 4. A Rocket State pod made by the provider, carried by a context, read with selectors
const createLines = () => pod<Line[]>(startLines);
const PodContext = createContext<ReturnType<typeof createLines> | null>(null);
function PodProvider({ children }: { children: ReactNode }) {
  const [lines$] = useState(createLines);
  useEffect(() => {
    setQuantity = (id, quantity) => lines$.set((current) => withQuantity(current, id, quantity));
  }, []);
  return <PodContext.Provider value={lines$}>{children}</PodContext.Provider>;
}
function LineCountFromPod() {
  runs.LineCount += 1;
  const lines$ = useContext(PodContext)!;
  return <span>{usePodValue(() => lines$.get().length)} lines</span>;
}
function QuantityFromPod() {
  runs.FuelCellQuantity += 1;
  const lines$ = useContext(PodContext)!;
  return <span>{usePodValue(() => fuelCellOf(lines$.get()))} fuel cells</span>;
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
    root.render(
      <Provider>
        <LineCount />
        <Quantity />
      </Provider>,
    ),
  );
  for (const counter of Object.keys(runs) as Array<keyof typeof runs>) runs[counter] = 0;
  await act(async () => setQuantity('fuel-cell', 2));
  console.log(
    `${name}: fuel cell quantity 1 -> 2: LineCount badge ran ${runs.LineCount}x (its memo child ${runs['LineCount memo child']}x), quantity reader ran ${runs.FuelCellQuantity}x; screen "${rootElement.textContent}"`,
  );
  await act(async () => root.unmount());
}
