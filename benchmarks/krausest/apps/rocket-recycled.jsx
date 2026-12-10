// Recycled-rows variant (no keyExtractor: rows reused by index, the counterpart of
// Legend's <For optimized />) of the Rocket State counterpart of the official krausest Legend-State app, mirrored
// one-to-one: same actions, same row markup, same (index-based) selection logic.
import { launchPods, pod } from "rocket-state";
import { Satellite } from "rocket-state/react";
import React from "react";
import { createRoot } from "react-dom/client";
import { buildData, GlyphIcon, Main } from "./shared.jsx";

// Like Legend's `selectedItem`, this holds the row pod (addressed by index), so a
// row removed while selected leaves it pointing at whatever now sits at that index.
let selectedRow$ = undefined;
const rows$ = pod([]);

function run() { rows$.set(buildData(1000)); }
function runLots() { rows$.set(buildData(10000)); }
function add() { rows$.set(rows$.peek().concat(buildData(1000))); }
function update() {
    launchPods(() => {
        const length = rows$.peek().length;
        for (let index = 0; index < length; index += 10) {
            rows$[index].label.set((label) => label + " !!!");
        }
    });
}
function remove(row) {
    rows$.remove((item) => item === row);
}
function select(row$) {
    if (selectedRow$ !== undefined) { selectedRow$.selected.set(false); }
    row$.selected.set(true);
    selectedRow$ = row$;
}
function swapRows() {
    const rows = rows$.peek().slice();
    const tmp = rows[1];
    rows[1] = rows[998];
    rows[998] = tmp;
    rows$.set(rows);
}
function clear() { rows$.set([]); }

// The Each row tracks this `row$.get()`, so the row re-renders when its item changes
function renderRow(row$) {
    const row = row$.get();
    return (
        <tr className={row.selected ? "danger" : ""}>
            <td className="col-md-1">{row.id}</td>
            <td className="col-md-4"><a onClick={() => select(row$)}>{row.label}</a></td>
            <td className="col-md-1"><a onClick={() => remove(row)}>{GlyphIcon}</a></td>
            <td className="col-md-6"></td>
        </tr>
    );
}

const RowList = () => {
    return <Satellite.Each pod={rows$}>{renderRow}</Satellite.Each>;
};

const actions = { run, runLots, add, update, clear, swapRows };

createRoot(document.getElementById("main")).render(<Main actions={actions} RowList={RowList} />);
