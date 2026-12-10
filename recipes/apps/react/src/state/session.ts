import { liftoff, origin, pod, restorePods, satellite } from 'rocket-state';
import { counts$ } from './crew';
import { settings$ } from './settings';

export const session$ = pod<{ user: string | null; log: string[] }>(
  { user: null, log: [] },
  { identify: 'Session' },
);

// A satellite runs now and whenever a pod it read changes. This one keeps the tab's
// title in step with the crew; it reads two fields and runs once when both change.
satellite(
  () => {
    document.title = `${counts$.onBoard.get()} on board, ${counts$.ashore.get()} ashore`;
  },
  { identify: 'Tab title' },
);

// `liftoff` waits until something is true, once: here, a full crew.
void liftoff(() => counts$.ashore.get() === 0, { identify: 'All aboard' }).then(() => {
  session$.log.push('All aboard', origin('liftoff: all aboard'));
});

export function signIn(user: string): void {
  session$.user.set(user, origin('SignInForm'));
}

/** Everything back to how it started, in one launch, except what the user chose. */
export function signOut(): void {
  restorePods({ except: [settings$] }, origin('SignOutButton'));
}
