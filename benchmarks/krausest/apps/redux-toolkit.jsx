// Redux Toolkit: the official "react-redux-hooks" app (./redux-hooks.jsx) with its store
// rewritten the way the Redux Toolkit docs teach: `configureStore` and a `createSlice`
// whose reducers "mutate" an Immer draft. Rows and row list are unchanged. Written for
// this comparison (the js-framework-benchmark has no Redux Toolkit app).
import React, { useCallback } from "react";
import { createRoot } from "react-dom/client";
import { configureStore, createSlice } from "@reduxjs/toolkit";
import { Provider, useDispatch, useSelector } from "react-redux";
import { buildData, GlyphIcon, Main } from "./shared.jsx";

const rowsSlice = createSlice({
  name: "rows",
  initialState: { data: [], selected: 0 },
  reducers: {
    run: (state) => { state.data = buildData(1000); state.selected = 0; },
    runLots: (state) => { state.data = buildData(10000); state.selected = 0; },
    add: (state) => { state.data.push(...buildData(1000)); },
    update: (state) => {
      for (let i = 0; i < state.data.length; i += 10) {
        state.data[i].label += " !!!";
      }
    },
    remove: (state, action) => {
      const idx = state.data.findIndex((d) => d.id === action.payload);
      state.data.splice(idx, 1);
    },
    select: (state, action) => { state.selected = action.payload; },
    clear: (state) => { state.data = []; state.selected = 0; },
    swapRows: (state) => {
      if (state.data.length > 998) {
        const tmp = state.data[1];
        state.data[1] = state.data[998];
        state.data[998] = tmp;
      }
    },
  },
});

const { run, runLots, add, update, remove, select, clear, swapRows } = rowsSlice.actions;
const store = configureStore({ reducer: rowsSlice.reducer });

const Row = React.memo(({ data }) => {
  const isSelected = useSelector((state) => state.selected === data.id);
  const dispatch = useDispatch();
  const onSelect = useCallback(() => { dispatch(select(data.id)); }, [data]);
  const onRemove = useCallback(() => { dispatch(remove(data.id)); }, [data]);
  return (
    <tr className={isSelected ? "danger" : ""}>
      <td className="col-md-1">{data.id}</td>
      <td className="col-md-4"><a onClick={onSelect}>{data.label}</a></td>
      <td className="col-md-1"><a onClick={onRemove}>{GlyphIcon}</a></td>
      <td className="col-md-6"></td>
    </tr>
  );
});

const RowList = React.memo(() => {
  const rows = useSelector((state) => state.data);
  return rows.map((data) => <Row key={data.id} data={data} />);
});

const actions = {
  run: () => store.dispatch(run()),
  runLots: () => store.dispatch(runLots()),
  add: () => store.dispatch(add()),
  update: () => store.dispatch(update()),
  clear: () => store.dispatch(clear()),
  swapRows: () => store.dispatch(swapRows()),
};

createRoot(document.getElementById("main")).render(
  <Provider store={store}>
    <Main actions={actions} RowList={RowList} />
  </Provider>
);
