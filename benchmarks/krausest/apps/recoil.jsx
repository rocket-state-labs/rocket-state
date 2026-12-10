// Recoil: the store logic of the official "react-hooks" app (./react-hooks.jsx) held in
// atoms, with a selector family telling each row whether it is selected. Written for
// this comparison (the js-framework-benchmark no longer has a Recoil app).
//
// Recoil is archived and does not run on React 19, so THIS APP ALONE is bundled with
// React 18.3.1 (see build.mjs). Every other app uses the repository's React 19.
import React, { memo } from "react";
import { createRoot } from "react-dom/client";
import { atom, RecoilRoot, selectorFamily, useRecoilCallback, useRecoilValue } from "recoil";
import { buildData, GlyphIcon, Main } from "./shared.jsx";

const dataState = atom({ key: "data", default: [] });
const selectedState = atom({ key: "selected", default: 0 });
const isSelectedState = selectorFamily({
  key: "isSelected",
  get: (id) => ({ get }) => get(selectedState) === id,
});

// Recoil state can only be written from inside its root, so the actions are callbacks
function useActions() {
  const run = useRecoilCallback(({ set }) => () => { set(dataState, buildData(1000)); set(selectedState, 0); }, []);
  const runLots = useRecoilCallback(({ set }) => () => { set(dataState, buildData(10000)); set(selectedState, 0); }, []);
  const add = useRecoilCallback(({ set }) => () => { set(dataState, (data) => data.concat(buildData(1000))); }, []);
  const update = useRecoilCallback(({ set }) => () => {
    set(dataState, (data) => {
      const newData = data.slice(0);
      for (let i = 0; i < newData.length; i += 10) {
        const r = newData[i];
        newData[i] = { id: r.id, label: r.label + " !!!" };
      }
      return newData;
    });
  }, []);
  const clear = useRecoilCallback(({ set }) => () => { set(dataState, []); set(selectedState, 0); }, []);
  const swapRows = useRecoilCallback(({ set }) => () => {
    set(dataState, (data) => {
      const newData = [...data];
      if (data.length > 998) {
        const d1 = newData[1];
        newData[1] = newData[998];
        newData[998] = d1;
      }
      return newData;
    });
  }, []);
  return { run, runLots, add, update, clear, swapRows };
}

const Row = memo(({ item }) => {
  const isSelected = useRecoilValue(isSelectedState(item.id));
  const select = useRecoilCallback(({ set }) => () => { set(selectedState, item.id); }, [item.id]);
  const remove = useRecoilCallback(({ set }) => () => {
    set(dataState, (data) => {
      const idx = data.findIndex((d) => d.id === item.id);
      return [...data.slice(0, idx), ...data.slice(idx + 1)];
    });
  }, [item.id]);
  return (
    <tr className={isSelected ? "danger" : ""}>
      <td className="col-md-1">{item.id}</td>
      <td className="col-md-4"><a onClick={select}>{item.label}</a></td>
      <td className="col-md-1"><a onClick={remove}>{GlyphIcon}</a></td>
      <td className="col-md-6"></td>
    </tr>
  );
});

const RowList = () => {
  const data = useRecoilValue(dataState);
  return data.map((item) => <Row key={item.id} item={item} />);
};

const App = () => <Main actions={useActions()} RowList={RowList} />;

createRoot(document.getElementById("main")).render(<RecoilRoot><App /></RecoilRoot>);
