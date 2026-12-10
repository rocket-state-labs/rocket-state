import { Satellite } from 'rocket-state/react';
import { counts$ } from '../state/crew';

/**
 * Two numbers, each a field of a computed pod and each in its own <Satellite>: when
 * someone boards, the two text nodes change and this component does not render.
 */
export function Summary() {
  return (
    <p>
      <Satellite identify="Summary: on board">{counts$.onBoard}</Satellite> on board,{' '}
      <Satellite>{counts$.ashore}</Satellite> ashore
    </p>
  );
}
