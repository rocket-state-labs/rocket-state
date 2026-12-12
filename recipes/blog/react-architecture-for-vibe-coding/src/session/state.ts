// session/state.ts: who is signed in. The token is state too, and it has a name an agent never reads.
import { pod } from 'rocket-state';

interface SessionState {
  user: string | null;
  accessToken: string | null;
}

const sessionState$ = pod<SessionState>({ user: null, accessToken: null }, { identify: 'Session' });
export const session$ = sessionState$.readonly();

export function signIn(user: string, accessToken: string): void {
  sessionState$.set({ user, accessToken });
}

export function signOut(): void {
  sessionState$.reset();
}
