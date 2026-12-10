// Official krausest js-framework-benchmark "react-mobX" app
// (frameworks/keyed/react-mobX/src, Apache-2.0), its four files in one. Changes: the
// word lists / page chrome come from ./shared so every app renders identical DOM.
import React from "react";
import { createRoot } from "react-dom/client";
import { observable, action, makeObservable } from "mobx";
import { observer } from "mobx-react-lite";
import { buildData as buildPlainData, GlyphIcon, Main } from "./shared.jsx";

class RowStore {
  id;

  label;

  constructor(id, label) {
    makeObservable(this, {
      label: observable,
    });

    this.id = id;
    this.label = label;
  }
}

// The official data.js creates a RowStore per row; ./shared supplies the ids and labels
const buildData = (count) => buildPlainData(count).map((row) => new RowStore(row.id, row.label));

class RowsStore {
  rows = [];

  selectedRowId = null;

  constructor() {
    makeObservable(this, {
      rows: observable,
      selectedRowId: observable,
      delete: action,
      run: action,
      add: action,
      update: action,
      select: action,
      runLots: action,
      clear: action,
      swapRows: action,
    });
  }

  delete = (rowIdToDelete) => {
    const rowIndexToDelete = this.rows.findIndex((row) => row.id === rowIdToDelete);
    this.rows.splice(rowIndexToDelete, 1);
  };

  run = () => {
    this.rows = buildData(1000);
    this.selectedRowId = null;
  };

  add = () => {
    this.rows.push(...buildData(1000));
  };

  update = () => {
    for (let i = 0; i < this.rows.length; i += 10) {
      this.rows[i].label += " !!!";
    }
  };

  select = (rowId) => {
    this.selectedRowId = rowId;
  };

  runLots = () => {
    this.rows = buildData(10000);
    this.selectedRowId = null;
  };

  clear = () => {
    this.rows = [];
    this.selectedRowId = null;
  };

  swapRows = () => {
    if (this.rows.length > 998) {
      const item = this.rows[1];
      this.rows[1] = this.rows[998];
      this.rows[998] = item;
    }
  };
}

const Row = observer(({ data, isSelected, onDelete, onSelect }) => {
  return (
    <tr className={isSelected ? "danger" : ""}>
      <td className="col-md-1">{data.id}</td>
      <td className="col-md-4"><a onClick={() => onSelect(data.id)}>{data.label}</a></td>
      <td className="col-md-1"><a onClick={() => onDelete(data.id)}>{GlyphIcon}</a></td>
      <td className="col-md-6"></td>
    </tr>
  );
});

const store = new RowsStore();

const RowList = observer(() => {
  return store.rows.map((row) => (
    <Row
      key={row.id}
      data={row}
      onSelect={store.select}
      onDelete={store.delete}
      isSelected={store.selectedRowId === row.id}
    />
  ));
});

const actions = {
  run: store.run,
  runLots: store.runLots,
  add: store.add,
  update: store.update,
  clear: store.clear,
  swapRows: store.swapRows,
};

createRoot(document.getElementById("main")).render(<Main actions={actions} RowList={RowList} />);
