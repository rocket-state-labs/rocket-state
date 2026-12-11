/**
 * The app of Recoil's live stage: a shop whose state is three atoms and two selectors, and
 * `<ReportRecoilState selectors />` inside its `<RecoilRoot>`, rendered into the element it is
 * given. The stage's frame runs it (`recoilStage.frame.tsx`), and `tests/docs.recoilStage.test.ts`
 * presses its buttons against the real server. Its buttons are React's: a click is a real
 * handler calling a real Recoil setter.
 *
 * What it shows, one thing a button:
 *
 * - each atom a label of its own (`cart`, `coupon`, `session`), the token in `session` kept in
 *   the app by its key;
 * - `cartTotal`, a selector the summary reads, reported after the render that computed it;
 * - `shippingQuote`, an async selector of `cartTotal`, reported as a promise while it loads and
 *   with its value as it settles;
 * - the summary hidden: nothing reads the two selectors, so at the next change their labels end;
 * - the cart reset to its default.
 *
 * Recoil does not run on React 19, so this frame runs on the React 18 copy the repository
 * installs: its page imports it with `?frame&react=18`, and `react` and `react-dom`, as this
 * module, Recoil and the adapter import them, are React 18 in its script.
 *
 * Its code is the code the setup page shows: keep the two alike.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  atom,
  RecoilRoot,
  selector,
  useRecoilValue,
  useRecoilValueLoadable,
  useResetRecoilState,
  useSetRecoilState,
} from 'recoil';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';
import type { StageApp } from '../../hub/stage/runStage';

const PRICES: Record<string, number> = { 'fuel-cell': 40, 'heat-shield': 120 };

/** How long the shipping quote's request takes, so that it is seen loading. */
export const QUOTE_ANSWER_MILLISECONDS = 900;

const cartState = atom({ key: 'cart', default: { items: [] as string[] } });
const couponState = atom<string | null>({ key: 'coupon', default: null });
const sessionState = atom({
  key: 'session',
  default: { user: null as string | null, accessToken: null as string | null },
});

const cartTotal = selector({
  key: 'cartTotal',
  get: ({ get }) => {
    const sum = get(cartState).items.reduce((total, id) => total + PRICES[id], 0);
    return get(couponState) === null ? sum : Math.round(sum * 0.9);
  },
});

/** A request, as a carrier would answer it: free over $100. */
const shippingQuote = selector({
  key: 'shippingQuote',
  get: async ({ get }) => {
    const total = get(cartTotal);
    await new Promise((resolve) => setTimeout(resolve, QUOTE_ANSWER_MILLISECONDS));
    return { fee: total > 100 ? 0 : 9, days: 3 };
  },
});

/** What the page shows beside the app, as the last render committed it. */
interface CommittedView {
  items: string[];
  coupon: string | null;
  user: string | null;
  total: string;
  shipping: string;
}

/** Tells the page what a component committed: the parts of the view it shows. */
type Commit = (part: Partial<CommittedView>) => void;

/** The part of the app that reads the two selectors: unmounted, nothing reads them. */
function Summary({ onCommit }: { onCommit: Commit }) {
  const total = useRecoilValue(cartTotal);
  const quote = useRecoilValueLoadable(shippingQuote);
  const shipping = quote.state === 'hasValue' ? `$${quote.contents.fee}` : 'loading';

  React.useEffect(() => {
    onCommit({ total: `$${total}`, shipping });
  });

  return (
    <p className="stage-note">
      <code>{'<Summary>'}</code> reads <code>cartTotal</code> and <code>shippingQuote</code>.
    </p>
  );
}

function Shop({ onCommit }: { onCommit: Commit }) {
  const cart = useRecoilValue(cartState);
  const coupon = useRecoilValue(couponState);
  const session = useRecoilValue(sessionState);
  const setCart = useSetRecoilState(cartState);
  const setCoupon = useSetRecoilState(couponState);
  const setSession = useSetRecoilState(sessionState);
  const resetCart = useResetRecoilState(cartState);
  const [isSummaryShown, setSummaryShown] = React.useState(true);

  React.useEffect(() => {
    const notRead = isSummaryShown ? {} : { total: 'not read', shipping: 'not read' };
    onCommit({ items: cart.items, coupon, user: session.user, ...notRead });
  });

  const add = (id: string) => setCart((current) => ({ items: [...current.items, id] }));

  return (
    <>
      <div className="stage-controls">
        <button className="stage-control" type="button" onClick={() => add('fuel-cell')}>
          <b>Add a fuel cell</b>
          <span>setCart</span>
        </button>
        <button className="stage-control" type="button" onClick={() => add('heat-shield')}>
          <b>Add a heat shield</b>
          <span>setCart</span>
        </button>
        <button className="stage-control" type="button" onClick={() => setCoupon('ORBIT10')}>
          <b>Apply ORBIT10</b>
          <span>setCoupon</span>
        </button>
        <button
          className="stage-control"
          type="button"
          onClick={() => setSession({ user: 'ada', accessToken: 'tok_4f9c2e71' })}
        >
          <b>Sign in</b>
          <span>setSession, with a token</span>
        </button>
        <button className="stage-control" type="button" onClick={() => setSummaryShown((shown) => !shown)}>
          <b>{isSummaryShown ? 'Hide the summary' : 'Show the summary'}</b>
          <span>{isSummaryShown ? 'nothing reads the selectors' : 'the selectors are read again'}</span>
        </button>
        <button className="stage-control" type="button" onClick={resetCart}>
          <b>Empty the cart</b>
          <span>useResetRecoilState</span>
        </button>
      </div>
      {isSummaryShown ? (
        <Summary onCommit={onCommit} />
      ) : (
        <p className="stage-note">
          The summary is hidden: change the cart, and the labels of the selectors end.
        </p>
      )}
      <p className="stage-note">
        Recoil on React <code>{React.version}</code>, the React it runs on.
      </p>
    </>
  );
}

/** Renders the shop into `appElement`; `showView` is called whenever what it shows changed. */
export function createRecoilStageApp(showView: () => void, appElement: HTMLElement): StageApp {
  let view: CommittedView = { items: [], coupon: null, user: null, total: '', shipping: '' };
  const root = createRoot(appElement);
  root.render(
    <RecoilRoot>
      <ReportRecoilState selectors />
      <Shop
        onCommit={(part) => {
          view = { ...view, ...part };
          showView();
        }}
      />
    </RecoilRoot>,
  );
  return {
    // The app's own buttons are the controls: they are React's, in the frame
    controls: [],
    readView: () => [
      { name: 'Cart', value: view.items.length === 0 ? 'empty' : view.items.join(', ') },
      { name: 'Total', value: view.total },
      { name: 'Shipping', value: view.shipping },
      { name: 'Coupon', value: view.coupon ?? 'none' },
      { name: 'Signed in', value: view.user ?? 'no' },
    ],
    act() {
      // Nothing: every action is a button the app renders
    },
    stop() {
      root.unmount();
    },
  };
}
