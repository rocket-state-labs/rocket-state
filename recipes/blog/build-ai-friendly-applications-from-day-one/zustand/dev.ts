// dev.ts: the session and the connection, behind one check the bundler settles.
import { rocketStateMcp } from 'rocket-state/adapters';

export function enableAgentSession(): void {
  if (process.env.NODE_ENV !== 'production') {
    rocketStateMcp.enable({
      name: 'Orbit Supply',
      port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
    });
  }
}
