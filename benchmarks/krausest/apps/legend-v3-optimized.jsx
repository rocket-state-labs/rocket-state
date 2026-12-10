// Legend-State v3 build of the "optimized" variant (<For optimized />) of the official krausest js-framework-benchmark Legend-State app
// (frameworks/keyed/legend-state/src/main.jsx, Apache-2.0). Changes: createRoot instead of
// ReactDOM.render, and the word lists / buildData / Button / page chrome come from ./shared.
import { beginBatch, endBatch, observable } from "@legendapp/state-v3";
import { For, useSelector } from "@legendapp/state-v3/react";
import React from "react";
import { createRoot } from "react-dom/client";
import { buildData, GlyphIcon, Main } from "./shared.jsx";

let selectedItem = undefined;
const arr$ = observable([]);

function run() { arr$.set(buildData(1000)); }
function runLots() { arr$.set(buildData(10000)); }
function add() { arr$.set(arr$.concat(buildData(1000))); }
function update() {
    beginBatch();
    const length = arr$.length;
    for (let i = 0; i < length; i += 10) {
        arr$[i].label.set(v => v + " !!!");
    }
    endBatch();
}
function remove(itemData) {
    const idx = arr$.peek().indexOf(itemData);
    arr$.splice(idx, 1);
}
function select(item) {
    if (selectedItem !== undefined) { selectedItem.selected.set(false); }
    item.selected.set(true);
    selectedItem = item;
}
function swapRows() {
    const arr = arr$.slice();
    const tmp = arr[1];
    arr[1] = arr[998];
    arr[998] = tmp;
    arr$.set(arr);
}
function clear() { arr$.set([]); }

const Row = ({ item }) => {
    const itemData = useSelector(item);
    const { label, selected, id } = itemData;
    return (
        <tr className={selected ? "danger" : ""}>
            <td className="col-md-1">{id}</td>
            <td className="col-md-4"><a onClick={() => select(item)}>{label}</a></td>
            <td className="col-md-1"><a onClick={() => remove(itemData)}>{GlyphIcon}</a></td>
            <td className="col-md-6"></td>
        </tr>
    )
}

const RowList = () => { return <For each={arr$} item={Row} optimized />; };

const actions = { run, runLots, add, update, clear, swapRows };

createRoot(document.getElementById("main")).render(<Main actions={actions} RowList={RowList} />);
