// Shared by all benchmark apps so that data generation, buttons and page
// chrome are byte-for-byte identical. Taken from the official krausest
// js-framework-benchmark Legend-State app (frameworks/keyed/legend-state, Apache-2.0).
import React, { memo } from 'react';

const A = ['pretty', 'large', 'big', 'small', 'tall', 'short', 'long', 'handsome', 'plain', 'quaint', 'clean',
  'elegant', 'easy', 'angry', 'crazy', 'helpful', 'mushy', 'odd', 'unsightly', 'adorable', 'important', 'inexpensive',
  'cheap', 'expensive', 'fancy'];
const C = ['red', 'yellow', 'blue', 'green', 'pink', 'brown', 'purple', 'brown', 'white', 'black', 'orange'];
const N = ['table', 'chair', 'house', 'bbq', 'desk', 'car', 'pony', 'cookie', 'sandwich', 'burger', 'pizza', 'mouse',
  'keyboard'];

const random = (max) => Math.round(Math.random() * 1000) % max;

let nextId = 1;
export function buildData(count) {
  let data = new Array(count);
  for (let i = 0; i < count; i++) {
    data[i] = {
      id: nextId++,
      label: `${A[random(A.length)]} ${C[random(C.length)]} ${N[random(N.length)]}`,
    };
  }
  return data;
}

export const GlyphIcon = <span className="glyphicon glyphicon-remove" aria-hidden="true"></span>;

export const Button = memo(({ id, title, cb }) => (
  <div className="col-sm-6 smallpad">
    <button type="button" className="btn btn-primary btn-block" id={id} onClick={cb}>{title}</button>
  </div>
));

/**
 * The page of the official app: heading, six buttons and the table. The heading is the
 * same for every app (the official ones name their library) so all render identical DOM.
 * Apps whose rows come from a parent component's state pass them as children.
 */
export function Page({ actions, children }) {
  return (
    <div className="container">
      <div className="jumbotron">
        <div className="row">
          <div className="col-md-6"><h1>js-framework-benchmark</h1></div>
          <div className="col-md-6"><div className="row">
            <Button id="run" title="Create 1,000 rows" cb={actions.run} />
            <Button id="runlots" title="Create 10,000 rows" cb={actions.runLots} />
            <Button id="add" title="Append 1,000 rows" cb={actions.add} />
            <Button id="update" title="Update every 10th row" cb={actions.update} />
            <Button id="clear" title="Clear" cb={actions.clear} />
            <Button id="swaprows" title="Swap Rows" cb={actions.swapRows} />
          </div></div>
        </div>
      </div>
      <table className="table table-hover table-striped test-data"><tbody>{children}</tbody></table>
      <span className="preloadicon glyphicon glyphicon-remove" aria-hidden="true"></span>
    </div>
  );
}

/** The official app's `Main` component, for apps whose row list subscribes to a store by itself. */
export function Main({ actions, RowList }) {
  return <Page actions={actions}><RowList /></Page>;
}
