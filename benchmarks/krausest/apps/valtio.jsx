// Official krausest js-framework-benchmark "valtio" app
// (frameworks/keyed/valtio/src/main.jsx, Apache-2.0). Changes: createRoot instead of
// ReactDOM.render, and the word lists / page chrome come from ./shared so every app
// renders identical DOM. Rows are still written into the proxy one by one, as in the
// official app.
import React, { memo } from "react";
import { createRoot } from "react-dom/client";
import { proxy, useSnapshot } from "valtio";
import { buildData, GlyphIcon, Main } from "./shared.jsx";

function assignData(data, offset = 0) {
  const rows = buildData(data.length - offset);
  for (let i = offset; i < data.length; i++) {
    data[i] = rows[i - offset];
  }
  return data;
}

const state = proxy({ data: [], selected: 0 });
const dispatch = (action) => {
  switch (action.type) {
    case "RUN":
      state.data = new Array(1000);
      assignData(state.data);
      state.selected = 0;
      break;
    case "RUN_LOTS":
      state.data = new Array(10000);
      assignData(state.data);
      state.selected = 0;
      break;
    case "ADD": {
      const offset = state.data.length;
      state.data.length += 1000;
      assignData(state.data, offset);
      state.selected = 0;
      break;
    }
    case "UPDATE": {
      for (let i = 0; i < state.data.length; i += 10) {
        const r = state.data[i];
        state.data[i] = { id: r.id, label: r.label + " !!!" };
      }
      break;
    }
    case "REMOVE": {
      const idx = state.data.findIndex((d) => d.id === action.id);
      state.data.splice(idx, 1);
      break;
    }
    case "SELECT":
      state.selected = action.id;
      break;
    case "CLEAR":
      state.data = [];
      state.selected = 0;
      break;
    case "SWAP_ROWS": {
      const tmp = state.data[1];
      state.data[1] = state.data[998];
      state.data[998] = tmp;
      break;
    }
  }
};

const Row = memo(({ id, label, isSelected }) => {
  return (
    <tr className={isSelected ? "danger" : ""}>
      <td className="col-md-1">{id}</td>
      <td className="col-md-4"><a onClick={() => dispatch({ type: "SELECT", id })}>{label}</a></td>
      <td className="col-md-1"><a onClick={() => dispatch({ type: "REMOVE", id })}>{GlyphIcon}</a></td>
      <td className="col-md-6"></td>
    </tr>
  );
});

const RowList = memo(() => {
  const { data, selected } = useSnapshot(state);
  return data.map((item) => <Row key={item.id} id={item.id} label={item.label} isSelected={selected === item.id} />);
});

const actions = {
  run: () => dispatch({ type: "RUN" }),
  runLots: () => dispatch({ type: "RUN_LOTS" }),
  add: () => dispatch({ type: "ADD" }),
  update: () => dispatch({ type: "UPDATE" }),
  clear: () => dispatch({ type: "CLEAR" }),
  swapRows: () => dispatch({ type: "SWAP_ROWS" }),
};

createRoot(document.getElementById("main")).render(<Main actions={actions} RowList={RowList} />);
