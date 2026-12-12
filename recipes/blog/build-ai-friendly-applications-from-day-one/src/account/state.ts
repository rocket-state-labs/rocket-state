import { pod } from 'rocket-state';
import { seedAccount } from '../seed.ts';

interface Account {
  user: string;
  email: string;
  accessToken: string;
}

// Synthetic account. `accessToken` is a key `defaultRedactedKeys` names; `email` is not.
export const account$ = pod<Account>({ ...seedAccount }, { identify: 'Account' });

export function signIn(user: string, accessToken: string): void {
  account$.set({ ...account$.peek(), user, accessToken });
}
