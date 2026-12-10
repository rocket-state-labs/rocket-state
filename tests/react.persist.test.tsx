import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { persist, restorePods, type PersistOption } from '../src';
import { usePod, usePodValue } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

/** In-memory synchronous storage (behaves like `localStorage`) that counts its reads. */
function createMemoryStorage(initialEntries: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initialEntries));
  const storage = {
    getItem: vi.fn((key: string): string | null => entries.get(key) ?? null),
    setItem: (key: string, value: string): void => {
      entries.set(key, value);
    },
  };
  return { storage, entries };
}

describe('usePod() with persist(...)', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    vi.unstubAllGlobals();
  });

  it('keeps a component-scoped pod in localStorage under a key', () => {
    const { storage, entries } = createMemoryStorage({ draft: '"Saved draft"' });
    vi.stubGlobal('localStorage', storage);
    const pods: Array<{ set(text: string): void }> = [];
    function DraftEditor() {
      const draft$ = usePod('', { persist: persist('draft') });
      pods.push(draft$);
      const isHydrated = usePodValue(draft$.isHydrated);
      const text = usePodValue(draft$);
      return <span>{isHydrated ? text : 'loading'}</span>;
    }
    const { container } = render(<DraftEditor />);
    expect(container.textContent).toBe('Saved draft');

    act(() => pods[0].set('Edited draft'));
    expect(container.textContent).toBe('Edited draft');
    expect(entries.get('draft')).toBe('"Edited draft"');
  });

  it('reads storage once, when the pod is created, and not again on later renders', () => {
    const { storage } = createMemoryStorage({ draft: '"Saved draft"' });
    const kept = persist({ key: 'draft', storage });
    function DraftEditor({ label }: { label: string }) {
      const draft$ = usePod('', { persist: kept });
      return <span>{label + usePodValue(draft$)}</span>;
    }
    const { container, rerender } = render(<DraftEditor label="a:" />);
    rerender(<DraftEditor label="b:" />);
    expect(container.textContent).toBe('b:Saved draft');
    expect(storage.getItem).toHaveBeenCalledTimes(1);
  });

  it('throws for a key as such, before storage is read', () => {
    const { storage } = createMemoryStorage({ draft: '"Saved draft"' });
    vi.stubGlobal('localStorage', storage);
    function DraftEditor() {
      usePod('', { persist: 'draft' as unknown as PersistOption });
      return null;
    }
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(() => render(<DraftEditor />)).toThrow("Rocket State: persist takes persist('key')");
    } finally {
      consoleError.mockRestore();
    }
    expect(storage.getItem).not.toHaveBeenCalled();
  });
});
