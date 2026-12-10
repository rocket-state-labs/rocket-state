'use client';

import React, { useEffect, type ReactNode } from 'react';
import { Satellite } from 'rocket-state/react';
import { catalog$, type Catalog } from './flight';

export function CatalogHydrator({ catalog, children }: { catalog: Catalog; children: ReactNode }) {
  useEffect(() => {
    catalog$.hydrate(catalog);
  }, [catalog]);
  return <>{children}</>;
}

export function RocketCount() {
  return (
    <p id="rocket-count">
      <Satellite>{() => catalog$.rockets.get().length}</Satellite>
    </p>
  );
}
