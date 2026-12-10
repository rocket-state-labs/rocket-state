import { NO_DEPENDENCIES } from '../../src/tracking';

/**
 * Set up before every test file of the freeze check (`vitest.freeze.config.mjs`).
 *
 * `NO_DEPENDENCIES` is one empty map shared by every reaction that has read nothing,
 * every stopped satellite and every list row that read only its whole item; an
 * `onChange` listener records into the map it has. Nothing may ever write into the
 * shared one: here, for the whole suite, writing into it throws.
 */
for (const method of ['set', 'delete', 'clear'] as const) {
  Object.defineProperty(NO_DEPENDENCIES, method, {
    configurable: true,
    value: () => {
      throw new Error(`Rocket State freeze check: NO_DEPENDENCIES.${method}() was called`);
    },
  });
}
