import { Satellite } from 'rocket-state/react';
import { flight$ } from '../state/flight';

// Rendered on request, so that the mistake below shows up as a failed request
// and not as a failed build
export const dynamic = 'force-dynamic';

/** The mistake the docs warn about: `rocket-state/react` used in a Server Component. */
export default function MisusePage() {
  return (
    <p>
      <Satellite>{flight$.commander}</Satellite>
    </p>
  );
}
