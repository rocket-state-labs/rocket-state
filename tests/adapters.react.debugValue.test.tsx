import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMemo, useReducer, useReport, useState } from '../src/adapters/react';
import { cleanup, render } from './helpers/reactHarness';

/**
 * The label React DevTools shows beside a labelled hook: each calls `useDebugValue` with
 * its label, which does nothing outside DevTools.
 */
const debugValues = vi.hoisted(() => [] as unknown[]);

vi.mock('react', async (importOriginal) => {
  const namespace = await importOriginal<{ default: typeof import('react') }>();
  // (React's exports, read from `default`: those of React 16 and 17 are not found by name)
  const actual = namespace.default as typeof import('react') & Record<string, unknown>;
  return {
    ...namespace,
    ...actual,
    useDebugValue: (value: unknown) => {
      debugValues.push(value);
      actual.useDebugValue(value);
    },
  };
});

afterEach(() => {
  cleanup();
  debugValues.length = 0;
});

describe('the value React DevTools shows for a labelled hook', () => {
  it('is its label', () => {
    function Shop() {
      const [items] = useState(['tea'], { identify: 'Cart items' });
      const [form] = useReducer((state: string) => state, '', { identify: 'Checkout form' });
      const total = useMemo(() => items.length, [items], { identify: 'Cart total' });
      useReport(form, { identify: 'Form shown' });
      return <b>{total}</b>;
    }
    render(<Shop />);

    expect(debugValues).toEqual(['Cart items', 'Checkout form', 'Cart total', 'Form shown']);
  });

  it('is never given by a hook without a label', () => {
    function Shop() {
      const [items] = useState(['tea']);
      const [form] = useReducer((state: string) => state, '');
      const total = useMemo(() => items.length + form.length, [items, form]);
      return <b>{total}</b>;
    }
    render(<Shop />);

    expect(debugValues).toEqual([]);
  });
});
