// Official krausest js-framework-benchmark "react-redux-hooks" app
// (frameworks/keyed/react-redux-hooks/src/main.jsx, Apache-2.0): plain Redux with the
// react-redux hooks. Changes: the word lists / buildData / page chrome come from
// ./shared so every app renders identical DOM.
import React, { useCallback } from "react";
import { createRoot } from "react-dom/client";
import { legacy_createStore as createStore } from "redux";
import { Provider, useDispatch, useSelector } from "react-redux";
import { buildData, GlyphIcon, Main } from "./shared.jsx";

const store = createStore((state = { data: [], selected: 0 }, action) => {
  const { data, selected } = state;
  switch (action.type) {
    case "RUN":
      return { data: buildData(1000), selected: 0 };
    case "RUN_LOTS":
      return { data: buildData(10000), selected: 0 };
    case "ADD":
      return { data: data.concat(buildData(1000)), selected };
    case "UPDATE": {
      const newData = data.slice();
      for (let i = 0; i < newData.length; i += 10) {
        const r = newData[i];
        newData[i] = { id: r.id, label: r.label + " !!!" };
      }
      return { data: newData, selected };
    }
    case "REMOVE": {
      const newData = data.slice();
      newData.splice(data.indexOf(action.item), 1);
      return { data: newData, selected };
    }
    case "SELECT":
      return { data, selected: action.id };
    case "CLEAR":
      return { data: [], selected: 0 };
    case "SWAP_ROWS": {
      const newData = data.slice();
      if (data.length > 998) {
        const tmp = newData[1];
        newData[1] = newData[998];
        newData[998] = tmp;
      }
      return { data: newData, selected };
    }
  }
  return state;
});

const Row = React.memo(({ data }) => {
  const isSelected = useSelector((state) => state.selected === data.id);
  const dispatch = useDispatch();
  const select = useCallback(() => { dispatch({ type: "SELECT", id: data.id }); }, [data]);
  const remove = useCallback(() => { dispatch({ type: "REMOVE", item: data }); }, [data]);
  return (
    <tr className={isSelected ? "danger" : ""}>
      <td className="col-md-1">{data.id}</td>
      <td className="col-md-4"><a onClick={select}>{data.label}</a></td>
      <td className="col-md-1"><a onClick={remove}>{GlyphIcon}</a></td>
      <td className="col-md-6"></td>
    </tr>
  );
});

const RowList = React.memo(() => {
  const rows = useSelector((state) => state.data);
  return rows.map((data) => <Row key={data.id} data={data} />);
});

const actions = {
  run: () => store.dispatch({ type: "RUN" }),
  runLots: () => store.dispatch({ type: "RUN_LOTS" }),
  add: () => store.dispatch({ type: "ADD" }),
  update: () => store.dispatch({ type: "UPDATE" }),
  clear: () => store.dispatch({ type: "CLEAR" }),
  swapRows: () => store.dispatch({ type: "SWAP_ROWS" }),
};

createRoot(document.getElementById("main")).render(
  <Provider store={store}>
    <Main actions={actions} RowList={RowList} />
  </Provider>
);
