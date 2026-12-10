import { resolveInstrumentationEvent } from '../../src/devtools/resolveEvent';
import { setInstrumentationListener } from '../../src/instrumentation';
import type { InstrumentationEvent } from '../../src/types';

/**
 * Listens to the engine the way the DevTools bridge does: every raw event is
 * resolved first (hook names, trigger descriptions), and unlabelled ones are dropped.
 * Stop listening with `setInstrumentationListener(undefined)`.
 */
export function listenForDevToolsEvents(listener: (event: InstrumentationEvent) => void): void {
  setInstrumentationListener((...rawEvent) => {
    const event = resolveInstrumentationEvent(...rawEvent);
    if (event !== undefined) {
      listener(event);
    }
  });
}
