// Official krausest js-framework-benchmark "react-hooks" app
// (frameworks/keyed/react-hooks/src/main.jsx, Apache-2.0): React's own state,
// `useReducer` plus memoized rows. Changes: the word lists / buildData / page chrome
// come from ./shared so every app renders identical DOM.
import React, { memo, useMemo, useReducer } from "react";
import { createRoot } from "react-dom/client";
import { buildData, GlyphIcon, Page } from "./shared.jsx";

const initialState = { data: [], selected: 0 };

const listReducer = (state, action) => {
  const { data, selected } = state;

  switch (action.type) {
    case "RUN":
      return { data: buildData(1000), selected: 0 };
    case "RUN_LOTS":
      return { data: buildData(10000), selected: 0 };
    case "ADD":
      return { data: data.concat(buildData(1000)), selected };
    case "UPDATE": {
      const newData = data.slice(0);
      for (let i = 0; i < newData.length; i += 10) {
        const r = newData[i];
        newData[i] = { id: r.id, label: r.label + " !!!" };
      }
      return { data: newData, selected };
    }
    case "CLEAR":
      return { data: [], selected: 0 };
    case "SWAP_ROWS": {
      const newdata = [...data];
      if (data.length > 998) {
        const d1 = newdata[1];
        const d998 = newdata[998];
        newdata[1] = d998;
        newdata[998] = d1;
      }
      return { data: newdata, selected };
    }
    case "REMOVE": {
      const idx = data.findIndex((d) => d.id === action.id);
      return { data: [...data.slice(0, idx), ...data.slice(idx + 1)], selected };
    }
    case "SELECT":
      return { data, selected: action.id };
    default:
      return state;
  }
};

const Row = memo(({ selected, item, dispatch }) => (
  <tr className={selected ? "danger" : ""}>
    <td className="col-md-1">{item.id}</td>
    <td className="col-md-4"><a onClick={() => dispatch({ type: "SELECT", id: item.id })}>{item.label}</a></td>
    <td className="col-md-1"><a onClick={() => dispatch({ type: "REMOVE", id: item.id })}>{GlyphIcon}</a></td>
    <td className="col-md-6"></td>
  </tr>
), (prevProps, nextProps) => prevProps.selected === nextProps.selected && prevProps.item === nextProps.item);

const App = () => {
  const [{ data, selected }, dispatch] = useReducer(listReducer, initialState);
  // `dispatch` is stable, so the buttons never re-render (the official app memoizes its Jumbotron)
  const actions = useMemo(() => ({
    run: () => dispatch({ type: "RUN" }),
    runLots: () => dispatch({ type: "RUN_LOTS" }),
    add: () => dispatch({ type: "ADD" }),
    update: () => dispatch({ type: "UPDATE" }),
    clear: () => dispatch({ type: "CLEAR" }),
    swapRows: () => dispatch({ type: "SWAP_ROWS" }),
  }), [dispatch]);
  return (
    <Page actions={actions}>
      {data.map((item) => (
        <Row key={item.id} item={item} selected={selected === item.id} dispatch={dispatch} />
      ))}
    </Page>
  );
};

createRoot(document.getElementById("main")).render(<App />);
