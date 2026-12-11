/**
 * The live stage of React's own hooks: a small React app whose state is in `useReducer` and
 * `useState` of `rocket-state/adapters/react`, each with a label, rendered into the stage's
 * frame (`runFrameStage`), where it reports to a session of its own. Its buttons are React's:
 * a click is a real event handler calling a real setter.
 *
 * The add and coupon buttons are components of their own, so that the agent reads where each
 * change came from: `origin` is `AddButton` or `CouponButton`, from React's owner stack, which
 * React's development build keeps (the frame's script runs it, on the built site too).
 *
 * The frame is a window of its own, so what it throws stays in it: an error a render throws is
 * caught by the boundary below and reported by `reportRootErrors()`, and one a handler throws is
 * uncaught in the frame and reported by `reportErrors()`. The page that hosts it hears of
 * neither.
 *
 * It is the start of React's pages' stage: grow it there.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { reportErrors } from 'rocket-state/adapters';
import { reportRootErrors, useReducer, useState } from 'rocket-state/adapters/react';
import { runFrameStage } from '../../hub/stage/runFrameStage';

type CartAction = { type: 'added'; item: string } | { type: 'emptied' };

function cartReducer(items: string[], action: CartAction): string[] {
  return action.type === 'added' ? [...items, action.item] : [];
}

/** What the page shows beside the app: the last committed state, written by an effect. */
interface CommittedView {
  items: string[];
  coupon: string;
}

/** A part of the app that throws while it renders, once it is asked to. */
function Receipt({ isBroken, items }: { isBroken: boolean; items: string[] }) {
  if (isBroken) {
    throw new TypeError("Cannot read properties of undefined (reading 'total')");
  }
  return (
    <p className="stage-note">
      <code>{'<Cart>'}</code> holds {items.length === 0 ? 'nothing' : items.join(', ')}.
    </p>
  );
}

/** The boundary React's own documentation writes: it shows a line in place of what threw. */
class ReceiptBoundary extends React.Component<{ children: React.ReactNode }, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  override render() {
    return this.state.hasFailed ? (
      <p className="stage-note">The receipt failed to render.</p>
    ) : (
      this.props.children
    );
  }
}

/** A button of its own: the owner stack names it as where the cart's change came from. */
function AddButton({ onAdd }: { onAdd: () => void }) {
  return (
    <button className="stage-control" type="button" onClick={onAdd}>
      <b>Add a fuel cell</b>
      <span>dispatch(added)</span>
    </button>
  );
}

function CouponButton({ onApply }: { onApply: () => void }) {
  return (
    <button className="stage-control" type="button" onClick={onApply}>
      <b>Apply ORBIT10</b>
      <span>setCoupon</span>
    </button>
  );
}

function Cart({ onCommit }: { onCommit: (view: CommittedView) => void }) {
  const [items, dispatch] = useReducer(cartReducer, [] as string[], { identify: 'Cart' });
  const [coupon, setCoupon] = useState('', { identify: 'Coupon' });
  const [isReceiptBroken, setReceiptBroken] = React.useState(false);

  React.useEffect(() => {
    onCommit({ items, coupon });
  });

  return (
    <>
      <div className="stage-controls">
        <AddButton onAdd={() => dispatch({ type: 'added', item: 'fuel-cell' })} />
        <button className="stage-control" type="button" onClick={() => dispatch({ type: 'emptied' })}>
          <b>Empty the cart</b>
          <span>dispatch(emptied)</span>
        </button>
        <CouponButton onApply={() => setCoupon('ORBIT10')} />
        <button className="stage-control" type="button" onClick={() => setCoupon((code) => code)}>
          <b>Set the same coupon</b>
          <span>setCoupon, no change</span>
        </button>
        <button className="stage-control is-throws" type="button" onClick={() => setReceiptBroken(true)}>
          <b>Break the receipt</b>
          <span>a render throws</span>
        </button>
        <button
          className="stage-control is-throws"
          type="button"
          onClick={() => {
            throw new Error('The checkout button is not wired yet');
          }}
        >
          <b>Check out</b>
          <span>its handler throws</span>
        </button>
      </div>
      <ReceiptBoundary>
        <Receipt isBroken={isReceiptBroken} items={items} />
      </ReceiptBoundary>
    </>
  );
}

runFrameStage({
  sessionName: 'Orbit Supply',
  createApp(showView, appElement) {
    let view: CommittedView = { items: [], coupon: '' };
    const stopReportingErrors = reportErrors();
    const root = createRoot(appElement as HTMLElement, reportRootErrors());
    root.render(
      <Cart
        onCommit={(committed) => {
          view = committed;
          showView();
        }}
      />,
    );
    return {
      // The app's own buttons are the controls: they are React's, in the frame
      controls: [],
      readView: () => [
        { name: 'Cart', value: view.items.length === 0 ? 'empty' : view.items.join(', ') },
        { name: 'Coupon', value: view.coupon === '' ? 'none' : view.coupon },
      ],
      act() {
        // Nothing: every action is a button the app renders
      },
      stop() {
        root.unmount();
        stopReportingErrors();
      },
    };
  },
});
