import type { Palette } from './palette.ts';

/**
 * The small things a cover's story is about, each drawn about a point, at a size: a cart, the
 * item that goes in it (a fuel cell), a lock for a value kept out of sight, a cloud, a rocket.
 * Each is a `<g>` a cover can move whole.
 */
interface At {
  x: number;
  y: number;
  /** 1 draws it about 40 units wide. */
  size?: number;
}

function group(at: At, inner: string, attributes = ''): string {
  const scale = at.size ?? 1;
  return `<g transform="translate(${at.x} ${at.y}) scale(${scale})"${attributes}>${inner}</g>`;
}

/** A shopping cart, its basket open at the top. */
export function cart(palette: Palette, at: At): string {
  const stroke = `fill="none" stroke="${palette.text}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`;
  return group(
    at,
    `<path d="M-24 -18h7l6 24h26l6-17h-34" ${stroke}/><circle cx="-6" cy="14" r="3.4" fill="${palette.text}"/><circle cx="12" cy="14" r="3.4" fill="${palette.text}"/>`,
  );
}

/** A fuel cell: the item of the demo's cart. A battery with the orange of the logo at its top. */
export function fuelCell(palette: Palette, at: At): string {
  return group(
    at,
    [
      `<rect x="-9" y="-14" width="18" height="28" rx="4" fill="${palette.panel}" stroke="${palette.orangeLight}" stroke-width="2.4"/>`,
      `<rect x="-4.5" y="-18" width="9" height="5" rx="1.5" fill="${palette.orangeLight}"/>`,
      `<path d="M1 -8l-5 9h5l-2 7 6-10h-5z" fill="${palette.orange}"/>`,
    ].join(''),
  );
}

/** A lock: a value the app keeps to itself. */
export function lock(palette: Palette, at: At): string {
  return group(
    at,
    `<path d="M-8 -4v-6a8 8 0 0 1 16 0v6" fill="none" stroke="${palette.textMuted}" stroke-width="3"/><rect x="-12" y="-4" width="24" height="19" rx="4" fill="${palette.textMuted}"/><circle cx="0" cy="5" r="2.6" fill="${palette.panel}"/>`,
  );
}

/** A cloud, the logo's own shape in outline. */
export function cloud(palette: Palette, at: At): string {
  return group(
    at,
    `<path d="M-20 10a10 10 0 0 1 1-20a14 14 0 0 1 26-4a11 11 0 0 1 13 13a7 7 0 0 1 0 11z" fill="none" stroke="${palette.orange}" stroke-width="2.6" stroke-linejoin="round"/>`,
  );
}

/** A rocket, nose up, and the flame under it. */
export function rocket(palette: Palette, at: At): string {
  return group(
    at,
    [
      `<path d="M0 -26c9 8 11 20 8 34h-16c-3-14-1-26 8-34z" fill="${palette.text}"/>`,
      `<circle cx="0" cy="-6" r="3.6" fill="${palette.sky}"/>`,
      `<path d="M-8 2l-8 10h8zM8 2l8 10h-8z" fill="${palette.textMuted}"/>`,
      `<path d="M-5 9q5 18 10 0z" fill="${palette.orange}"/>`,
    ].join(''),
  );
}
