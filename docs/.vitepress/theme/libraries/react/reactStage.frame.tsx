/**
 * The live stage of React's own hooks: a small shop whose state is in the hooks of
 * `rocket-state/adapters/react`, each with a label, rendered into the stage's frame
 * (`runFrameStage`), where it reports to a session of its own. Its buttons are React's: a
 * click is a real event handler calling a real setter, and the form is a real `<form action>`.
 *
 * What each part shows an agent:
 * - `Cart`, a `useReducer`: each action, and two dispatched in one click as `{ batched }`.
 * - `Coupon`, a `useState`: the change alone, and no event for a set that changed nothing.
 * - `Total`, a `useMemo`: a value worked out from the two, reported as it is committed.
 * - `Sign-in`, a `useActionState`: the form's fields as the action, the password redacted,
 *   `isPending` going true and then false as the answer arrives.
 * - `Banner`, a `useState` in a component that can be dismissed: its label ends as it unmounts.
 *
 * The buttons are components of their own, so that the agent reads where each change came
 * from: `origin` is `AddButton`, `CouponButton` or `BannerCloseButton`, from React's owner stack,
 * which React's development build keeps (the frame's script runs it, on the built site too).
 *
 * The frame is a window of its own, so what it throws stays in it: an error a render throws is
 * caught by the boundary below and reported by `reportRootErrors()`, and one a handler throws is
 * uncaught in the frame and reported by `reportErrors()`. The page that hosts it hears of
 * neither.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { reportErrors } from 'rocket-state/adapters';
import {
  reportRootErrors,
  useActionState,
  useMemo,
  useReducer,
  useState,
} from 'rocket-state/adapters/react';
import { runFrameStage } from '../../hub/stage/runFrameStage';

const PRICES: Record<string, number> = { 'fuel-cell': 40, antenna: 25 };

type CartAction = { type: 'added'; item: string };

function cartReducer(items: string[], action: CartAction): string[] {
  return [...items, action.item];
}

/** What the page shows beside the app: the last committed state, written by an effect. */
interface CommittedView {
  items: string[];
  coupon: string;
  total: number;
  signIn: string;
}

/** A part of the app that throws while it renders, once it is asked to. */
function Receipt({ isBroken, total }: { isBroken: boolean; total: number }) {
  if (isBroken) {
    throw new TypeError("Cannot read properties of undefined (reading 'total')");
  }
  return (
    <p className="stage-note">
      <code>{'<Receipt>'}</code> shows ${total}.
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

function BundleButton({ onAdd }: { onAdd: () => void }) {
  return (
    <button className="stage-control" type="button" onClick={onAdd}>
      <b>Add the launch kit</b>
      <span>dispatch twice</span>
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

/** A promotion with a state of its own, which unmounts when it is dismissed: its label ends. */
function Banner({ onDismiss }: { onDismiss: () => void }) {
  const [message] = useState('Free shipping over $50', { identify: 'Banner' });
  return (
    <div className="stage-banner">
      <span>{message}</span>
      <BannerCloseButton onClose={onDismiss} />
    </div>
  );
}

function BannerCloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button className="stage-banner-close" type="button" onClick={onClose}>
      Dismiss
    </button>
  );
}

/** Pretends to ask a server, as a Server Function would answer. */
async function signIn(_message: string, form: FormData): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, 900));
  return `Welcome, ${String(form.get('email')).split('@')[0]}`;
}

function SignInForm({ onMessage }: { onMessage: (message: string) => void }) {
  const [message, submit, isPending] = useActionState(signIn, '', { identify: 'Sign-in' });
  React.useEffect(() => {
    onMessage(isPending ? 'pending' : message);
  });
  return (
    <form className="stage-form" action={submit}>
      <input name="email" aria-label="Email" defaultValue="ada@orbit.supply" />
      <input name="password" aria-label="Password" type="password" defaultValue="hunter2" />
      <button className="stage-control" type="submit" disabled={isPending}>
        <b>{isPending ? 'Signing in' : 'Sign in'}</b>
        <span>a form action</span>
      </button>
    </form>
  );
}

function Shop({ onCommit }: { onCommit: (view: CommittedView) => void }) {
  const [items, dispatch] = useReducer(cartReducer, [] as string[], { identify: 'Cart' });
  const [coupon, setCoupon] = useState('', { identify: 'Coupon' });
  const total = useMemo(
    () => {
      const sum = items.reduce((amount, item) => amount + (PRICES[item] ?? 0), 0);
      return coupon === '' ? sum : Math.round(sum * 0.9);
    },
    [items, coupon],
    { identify: 'Total' },
  );
  const [isBannerShown, setBannerShown] = React.useState(true);
  const [isReceiptBroken, setReceiptBroken] = React.useState(false);
  const [signInMessage, setSignInMessage] = React.useState('');

  React.useEffect(() => {
    onCommit({ items, coupon, total, signIn: signInMessage });
  });

  return (
    <>
      {/* (A line in its place, the same height: the frame keeps the height it had) */}
      {isBannerShown ? (
        <Banner onDismiss={() => setBannerShown(false)} />
      ) : (
        <p className="stage-banner is-dismissed">The banner unmounted: its label ended.</p>
      )}
      <div className="stage-controls">
        <AddButton onAdd={() => dispatch({ type: 'added', item: 'fuel-cell' })} />
        <BundleButton
          onAdd={() => {
            dispatch({ type: 'added', item: 'fuel-cell' });
            dispatch({ type: 'added', item: 'antenna' });
          }}
        />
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
      <SignInForm onMessage={setSignInMessage} />
      <ReceiptBoundary>
        <Receipt isBroken={isReceiptBroken} total={total} />
      </ReceiptBoundary>
    </>
  );
}

/** The few styles the shop adds to the frame's own (`frameStyles.ts`), in the same variables. */
const SHOP_STYLES = `
.stage-banner {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  min-height: 46px; box-sizing: border-box; margin: 0; padding: 8px 8px 8px 12px; border: 1px solid var(--rs-border); border-radius: 10px;
  background: var(--rs-orange-soft); font-size: 12.5px; color: var(--rs-text);
}
.stage-banner-close {
  flex: none; padding: 4px 10px; border: 1px solid var(--rs-border-strong); border-radius: 8px;
  background: var(--rs-paper); color: var(--rs-text-muted); font: inherit; font-size: 12px; cursor: pointer;
}
.stage-banner-close:hover { border-color: var(--rs-orange); color: var(--rs-text); }
.stage-banner-close:focus-visible { outline: 2px solid var(--rs-orange); outline-offset: 2px; }
.stage-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.stage-form input {
  min-width: 0; padding: 8px 10px; border: 1px solid var(--rs-border-strong); border-radius: 10px;
  background: var(--rs-paper); color: var(--rs-text); font-family: var(--rs-font-mono); font-size: 12px;
}
.stage-form input:focus-visible { outline: 2px solid var(--rs-orange); outline-offset: 1px; }
.stage-form .stage-control { grid-column: 1 / -1; }
.stage-control:disabled { opacity: 0.6; cursor: progress; }
/* Two columns down to a narrow frame, so that the shop is no taller than the view beside it */
@media (min-width: 250px) { .stage-controls { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 249px) { .stage-form { grid-template-columns: minmax(0, 1fr); } }
.stage-banner.is-dismissed { background: transparent; border-style: dashed; color: var(--rs-text-faint); }
`;

runFrameStage({
  sessionName: 'Orbit Supply',
  createApp(showView, appElement) {
    let view: CommittedView = { items: [], coupon: '', total: 0, signIn: '' };
    const styles = document.createElement('style');
    styles.textContent = SHOP_STYLES;
    document.head.appendChild(styles);
    const stopReportingErrors = reportErrors();
    const root = createRoot(appElement as HTMLElement, reportRootErrors());
    root.render(
      <Shop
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
        { name: 'Total', value: `$${view.total}` },
        { name: 'Sign-in', value: view.signIn === '' ? 'signed out' : view.signIn },
      ],
      act() {
        // Nothing: every action is a button the app renders
      },
      stop() {
        root.unmount();
        stopReportingErrors();
        styles.remove();
      },
    };
  },
});
