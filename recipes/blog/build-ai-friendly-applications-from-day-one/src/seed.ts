// Synthetic data only: no real person, address or credential is in this file.
export const seedCatalog = [
  { sku: 'fuel-cell', name: 'Fuel cell', unitPriceCents: 4000 },
  { sku: 'antenna', name: 'Antenna', unitPriceCents: 2500 },
] as const;

export const seedAccount = {
  user: 'ada',
  email: 'ada@example.test',
  accessToken: 'synthetic-token-0001',
} as const;
