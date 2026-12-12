// selector-pitfall.tsx: a Zustand selector that returns a new object on every call, the fix
// Zustand's documentation gives (useShallow), and the same read in pods. Prints what each showed,
// and the first error React printed, if any.
import { act, Component, type ReactElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';
import { newRoot } from './dom.ts';

const useCart = create(() => ({ items: ['fuel-cell'], coupon: 'ORBIT10' }));
const cart$ = pod({ items: ['fuel-cell'], coupon: 'ORBIT10' });

/** Shows the error a component threw, in its place. */
class Boundary extends Component<{ children: ReactNode }, { message: string | null }> {
  override state = { message: null as string | null };
  static getDerivedStateFromError(error: Error) {
    return { message: error.message };
  }
  override render() {
    return this.state.message === null ? this.props.children : <i>caught: {this.state.message}</i>;
  }
}

// #region pitfall
function NewObjectSelector() {
  // A new object on every call: Zustand 5 loops
  const { count, coupon } = useCart((cart) => ({ count: cart.items.length, coupon: cart.coupon }));
  return <b>{`${count} ${coupon}`}</b>;
}
function WithUseShallow() {
  // The documented fix: compare the object by its contents
  const { count, coupon } = useCart(
    useShallow((cart) => ({ count: cart.items.length, coupon: cart.coupon })),
  );
  return <b>{`${count} ${coupon}`}</b>;
}
function WithPods() {
  const count = usePodValue(() => cart$.items.get().length);
  const coupon = usePodValue(cart$.coupon);
  return <b>{`${count} ${coupon}`}</b>;
}
// #endregion pitfall

async function show(label: string, element: ReactElement) {
  const errors: string[] = [];
  const printError = console.error;
  console.error = (...parts: unknown[]) => {
    errors.push(String(parts[0]).split('\n')[0] ?? '');
  };
  const place = newRoot();
  const root = createRoot(place);
  await act(async () => root.render(<Boundary>{element}</Boundary>));
  console.error = printError;
  console.log(`${label} | screen: ${place.textContent} | first error: ${errors[0] ?? 'none'}`);
  await act(async () => root.unmount());
}

await show('Zustand, a selector that returns a new object', <NewObjectSelector />);
await show('Zustand, the same selector inside useShallow', <WithUseShallow />);
await show('Pods, two reads and no selector for the field', <WithPods />);
