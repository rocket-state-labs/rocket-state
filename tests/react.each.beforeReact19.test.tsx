import { it, vi } from 'vitest';

/**
 * Before React 19, React renders the default lane in a pass of its own, so a row of a
 * long list is told to render from `<RowWaker>`'s commit, never as its item is
 * written (see `RowList.run`). The code asks `React.use`, which came with React 19.
 * The React version matrix runs the whole suite on 16.8, 17 and 18; this file runs
 * the list's tests that depend on that boundary on the installed React with `use`
 * hidden, so that the path of older versions is checked by a plain `pnpm test` too.
 * (Each imported file reads the same check, and expects what that path does.)
 */
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<
    typeof import('react') & { default?: typeof import('react') }
  >();
  const react = { ...actual.default, ...actual, use: undefined };
  return { ...react, default: react };
});

// React 16.8 and 17 have no `useSyncExternalStore`, which the mock would have to hand on:
// the version matrix runs these files on those versions as they are, so this one adds nothing
const hasUseSyncExternalStore =
  typeof (await vi.importActual<typeof import('react')>('react')).useSyncExternalStore ===
  'function';
if (hasUseSyncExternalStore) {
  await import('./react.each.onePass.test');
  await import('./react.each.longList.test');
  await import('./react.each.click.test');
  await import('./react.each.random.test');
} else {
  it.skip("runs the list tests with React's `use` hidden on React 18 and later", () => {});
}
