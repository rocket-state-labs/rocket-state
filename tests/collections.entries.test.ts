import { describe, it, expect, afterEach } from 'vitest';
import * as core from '../src';
import { pod, restorePods, satellite } from '../src';
import { enableMapsAndSets as enableFromCollections } from '../src/collections';
import { enableMapsAndSets } from '../src/collections/react';

/**
 * Where the switch is imported from (decided 2026-12-04): its own entry,
 * `rocket-state/collections`, so that the core entry's size is the core's, and
 * `rocket-state/collections/react` for a React app that lists a Map or a Set. This file
 * turns the switch on through the second.
 */

describe('the entries of enableMapsAndSets()', () => {
  afterEach(() => {
    restorePods();
  });

  it('is not exported by the core entry', () => {
    expect('enableMapsAndSets' in core).toBe(false);
  });

  it('switches Map and Set pods on from rocket-state/collections/react', () => {
    enableMapsAndSets();
    const users$ = pod(new Map([['u1', { name: 'Ada' }]]));
    const seen: string[] = [];
    satellite(() => {
      seen.push(`${users$.get('u1').name.get()} ${users$.size}`);
    });

    users$.get('u1').name.set('Grace');
    users$.set('u2', { name: 'Hopper' });

    expect(seen).toEqual(['Ada 1', 'Grace 1', 'Grace 2']);
  });

  it('changes nothing when the switch of rocket-state/collections is called as well', () => {
    enableMapsAndSets();
    enableFromCollections();
    const tags$ = pod(new Set(['red']));

    tags$.add('blue');

    expect(tags$.has('blue')).toBe(true);
    expect(tags$.size).toBe(2);
  });
});
