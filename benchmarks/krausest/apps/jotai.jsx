// Jotai: the store logic of the official "react-hooks" app (./react-hooks.jsx) held in
// atoms, with each row deriving "am I selected" from a small atom of its own, which is
// the pattern the Jotai docs recommend for large lists. Written for this comparison
// (the js-framework-benchmark no longer has a Jotai app).
import React, { memo, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { atom, getDefaultStore, useAtomValue } from "jotai";
import { buildData, GlyphIcon, Main } from "./shared.jsx";

const dataAtom = atom([]);
const selectedAtom = atom(0);
const store = getDefaultStore();

function run() { store.set(dataAtom, buildData(1000)); store.set(selectedAtom, 0); }
function runLots() { store.set(dataAtom, buildData(10000)); store.set(selectedAtom, 0); }
function add() { store.set(dataAtom, (data) => data.concat(buildData(1000))); }
function update() {
  store.set(dataAtom, (data) => {
    const newData = data.slice(0);
    for (let i = 0; i < newData.length; i += 10) {
      const r = newData[i];
      newData[i] = { id: r.id, label: r.label + " !!!" };
    }
    return newData;
  });
}
function clear() { store.set(dataAtom, []); store.set(selectedAtom, 0); }
function swapRows() {
  store.set(dataAtom, (data) => {
    const newData = [...data];
    if (data.length > 998) {
      const d1 = newData[1];
      newData[1] = newData[998];
      newData[998] = d1;
    }
    return newData;
  });
}
function remove(id) {
  store.set(dataAtom, (data) => {
    const idx = data.findIndex((d) => d.id === id);
    return [...data.slice(0, idx), ...data.slice(idx + 1)];
  });
}
function select(id) { store.set(selectedAtom, id); }

const Row = memo(({ item }) => {
  const isSelected = useAtomValue(
    useMemo(() => atom((get) => get(selectedAtom) === item.id), [item.id]),
  );
  return (
    <tr className={isSelected ? "danger" : ""}>
      <td className="col-md-1">{item.id}</td>
      <td className="col-md-4"><a onClick={() => select(item.id)}>{item.label}</a></td>
      <td className="col-md-1"><a onClick={() => remove(item.id)}>{GlyphIcon}</a></td>
      <td className="col-md-6"></td>
    </tr>
  );
});

const RowList = () => {
  const data = useAtomValue(dataAtom);
  return data.map((item) => <Row key={item.id} item={item} />);
};

const actions = { run, runLots, add, update, clear, swapRows };

createRoot(document.getElementById("main")).render(<Main actions={actions} RowList={RowList} />);
