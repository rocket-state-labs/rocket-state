// Official krausest js-framework-benchmark "react-zustand" app
// (frameworks/keyed/react-zustand/src/main.jsx, Apache-2.0). Changes: the word lists /
// buildData / page chrome come from ./shared so every app renders identical DOM; the
// buttons take the store's actions directly (the official app reads each one through
// `useStore`, which never re-renders either).
import React, { memo, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { create } from "zustand";
import { buildData, GlyphIcon, Main } from "./shared.jsx";

const useStore = create((set) => ({
  data: [],
  selected: null,
  run: () => set({ data: buildData(1000) }),
  runLots: () => set({ data: buildData(10000) }),
  add: () => set((state) => ({ data: [...state.data, ...buildData(1000)] })),
  update: () =>
    set((state) => {
      let newData = state.data.slice(0);
      for (let i = 0, len = newData.length; i < len; i += 10) {
        const r = newData[i];
        newData[i] = { id: r.id, label: r.label + " !!!" };
      }
      return { data: newData };
    }),
  clear: () => set({ data: [] }),
  swapRows: () =>
    set((state) => {
      const d = state.data.slice(0);
      if (d.length > 998) {
        let tmp = d[1];
        d[1] = d[998];
        d[998] = tmp;
        return { data: d };
      }
      return state;
    }),
  remove: (id) =>
    set((state) => {
      const idx = state.data.findIndex((d) => d.id === id);
      return { data: [...state.data.slice(0, idx), ...state.data.slice(idx + 1)] };
    }),
  select: (id) => set({ selected: id }),
}));

const getSelect = (state) => state.select;
const getRemove = (state) => state.remove;

const Row = memo(({ item }) => {
  const select = useStore(getSelect);
  const remove = useStore(getRemove);
  const isSelected = useStore(useCallback((state) => state.selected === item.id, [item.id]));

  return (
    <tr className={isSelected ? "danger" : ""}>
      <td className="col-md-1">{item.id}</td>
      <td className="col-md-4"><a onClick={() => select(item.id)}>{item.label}</a></td>
      <td className="col-md-1"><a onClick={() => remove(item.id)}>{GlyphIcon}</a></td>
      <td className="col-md-6"></td>
    </tr>
  );
}, (prevProps, nextProps) => prevProps.item === nextProps.item);

const getItems = (state) => state.data;

const RowList = () => {
  // The official app (zustand 4) passes `shallow` as a second argument here. zustand 5
  // dropped that argument from `create`'s hook, and a selector that returns the array
  // itself needs no equality function.
  const items = useStore(getItems);
  return items.map((item) => <Row key={item.id} item={item} />);
};

const { run, runLots, add, update, clear, swapRows } = useStore.getState();
const actions = { run, runLots, add, update, clear, swapRows };

createRoot(document.getElementById("main")).render(<Main actions={actions} RowList={RowList} />);
